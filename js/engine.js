/**
 * engine.js
 * Integra o motor Stockfish 19 NNUE (WebAssembly single-threaded),
 * classificação avançada em estilo Chess.com (11 categorias + MultiPV 2)
 * e análise contextual multi-variante para o chat da posição.
 */
(function (global) {
  'use strict';

  const ChessApp = (global.ChessApp = global.ChessApp || {});

  const WORKER_URL = './vendor/stockfish-19-lite-single.js';
  const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const MISTAKE_KEYS = new Set(['imprecisao', 'erro', 'chance_perdida', 'capivara']);
  const HIGHLIGHT_BADGE_KEYS = new Set([
    'brilhante',
    'otimo',
    'imprecisao',
    'erro',
    'chance_perdida',
    'capivara'
  ]);

  let analysisWorker = null;
  let analysisInitPromise = null;
  let currentRunId = 0;

  let chatWorker = null;
  let chatInitPromise = null;
  let chatQueue = Promise.resolve();
  let chatRunId = 0;

  function terminateAnalysisWorker() {
    analysisInitPromise = null;
    if (analysisWorker) {
      analysisWorker.terminate();
      analysisWorker = null;
    }
  }

  function initWorker(w) {
    return new Promise(function (resolve, reject) {
      let uciOk = false;
      const timer = setTimeout(function () {
        w.removeEventListener('message', onMessage);
        w.removeEventListener('error', onError);
        reject(new Error('O motor Stockfish 19 demorou muito para iniciar.'));
      }, 25000);

      function onMessage(e) {
        const line = typeof e.data === 'string' ? e.data : '';
        if (line === 'uciok') {
          uciOk = true;
          w.postMessage('setoption name UCI_AnalyseMode value true');
          w.postMessage('setoption name Hash value 16');
          w.postMessage('isready');
        } else if (line === 'readyok' && uciOk) {
          clearTimeout(timer);
          w.removeEventListener('message', onMessage);
          w.removeEventListener('error', onError);
          w._currentMultiPv = 1;
          resolve(w);
        }
      }

      function onError(err) {
        clearTimeout(timer);
        w.removeEventListener('message', onMessage);
        w.removeEventListener('error', onError);
        reject(
          new Error('Erro ao carregar o Stockfish 19 WASM: ' + (err.message || 'desconhecido'))
        );
      }

      w.addEventListener('message', onMessage);
      w.addEventListener('error', onError);
      w.postMessage('uci');
    });
  }

  function ensureWorker(kind) {
    if (global.location && global.location.protocol === 'file:') {
      return Promise.reject(
        new Error('Web Workers são bloqueados no modo file://. Abra o site usando abrir-site.bat.')
      );
    }

    if (kind === 'chat') {
      if (chatWorker && chatInitPromise) return chatInitPromise;
      chatWorker = new Worker(WORKER_URL);
      chatInitPromise = initWorker(chatWorker).catch(function (err) {
        if (chatWorker) {
          chatWorker.terminate();
          chatWorker = null;
        }
        chatInitPromise = null;
        throw err;
      });
      return chatInitPromise;
    }

    if (analysisWorker && analysisInitPromise) return analysisInitPromise;
    analysisWorker = new Worker(WORKER_URL);
    analysisInitPromise = initWorker(analysisWorker).catch(function (err) {
      terminateAnalysisWorker();
      throw err;
    });
    return analysisInitPromise;
  }

  function waitForReady(w, isCancelledFn) {
    return new Promise(function (resolve, reject) {
      let finished = false;
      const timer = setTimeout(function () {
        if (!finished) {
          finished = true;
          cleanup();
          reject(new Error('Stockfish não respondeu a tempo.'));
        }
      }, 15000);

      const cancelInterval = isCancelledFn
        ? setInterval(function () {
            if (!finished && isCancelledFn()) {
              finished = true;
              cleanup();
              resolve(false);
            }
          }, 60)
        : null;

      function cleanup() {
        clearTimeout(timer);
        if (cancelInterval) clearInterval(cancelInterval);
        w.removeEventListener('message', onMsg);
        w.removeEventListener('error', onErr);
      }

      function onMsg(e) {
        const line = typeof e.data === 'string' ? e.data : '';
        if (line === 'readyok' && !finished) {
          finished = true;
          cleanup();
          resolve(true);
        }
      }

      function onErr(err) {
        if (!finished) {
          finished = true;
          cleanup();
          reject(new Error('Erro no Stockfish 19: ' + (err.message || 'falha no worker')));
        }
      }

      w.addEventListener('message', onMsg);
      w.addEventListener('error', onErr);
      w.postMessage('isready');
    });
  }

  function parseScoreLine(line, turn) {
    const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
    if (mateMatch) {
      let val = parseInt(mateMatch[1], 10);
      if (val === 0) {
        return { type: 'mate', value: turn === 'w' ? -1 : 1 };
      }
      if (turn === 'b') val = -val;
      return { type: 'mate', value: val };
    }

    const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
    if (cpMatch) {
      let val = parseInt(cpMatch[1], 10);
      if (turn === 'b') val = -val;
      return { type: 'cp', value: val };
    }

    return null;
  }

  function checkTerminalPosition(fen, turn) {
    if (typeof global.Chess !== 'function') return null;
    const checker = new global.Chess(fen);
    if (checker.in_checkmate()) {
      return {
        terminal: 'checkmate',
        evalObj: { type: 'mate', value: turn === 'w' ? -1 : 1, terminal: true },
        lines: []
      };
    }
    if (checker.in_draw() || checker.in_stalemate() || checker.insufficient_material()) {
      return {
        terminal: 'draw',
        evalObj: { type: 'cp', value: 0 },
        lines: []
      };
    }
    return null;
  }

  function uciSequenceToSan(fen, uciList, maxMoves) {
    if (!Array.isArray(uciList) || uciList.length === 0 || typeof global.Chess !== 'function') {
      return { bestSan: null, from: null, to: null, bestUci: null, pvSan: [] };
    }
    const sim = new global.Chess(fen);
    const pvSan = [];
    let firstMove = null;
    const limit = Math.min(uciList.length, maxMoves || 4);

    for (let i = 0; i < limit; i += 1) {
      const uci = uciList[i];
      if (!uci || uci.length < 4) break;
      const move = sim.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined
      });
      if (!move) break;
      if (!firstMove) {
        firstMove = {
          san: move.san,
          from: move.from,
          to: move.to,
          uci: uci
        };
      }
      pvSan.push(move.san);
    }

    return {
      bestSan: firstMove ? firstMove.san : null,
      from: firstMove ? firstMove.from : null,
      to: firstMove ? firstMove.to : null,
      bestUci: firstMove ? firstMove.uci : null,
      pvSan: pvSan
    };
  }

  function uciToMoveDetails(fen, uci) {
    const res = uciSequenceToSan(fen, uci ? [uci] : [], 1);
    return {
      san: res.bestSan || uci || '-',
      from: res.from,
      to: res.to
    };
  }

  async function evaluateMultiPvOnWorker(workerKind, fen, turn, depth, multiPvCount, isCancelledFn) {
    const terminal = checkTerminalPosition(fen, turn);
    if (terminal) return terminal;

    const w = await ensureWorker(workerKind);
    if (isCancelledFn && isCancelledFn()) return null;

    const pvCount = Math.max(1, Math.min(3, multiPvCount || 1));
    const searchDepth = depth || 12;

    if (w._currentMultiPv !== pvCount) {
      w.postMessage('setoption name MultiPV value ' + pvCount);
      const ready = await waitForReady(w, isCancelledFn);
      if (!ready) return null;
      w._currentMultiPv = pvCount;
    }

    if (isCancelledFn && isCancelledFn()) return null;

    return new Promise(function (resolve, reject) {
      const pvMap = {};
      let finished = false;
      let cancelInterval = null;

      function resetWorkerOnAbort() {
        if (workerKind === 'analysis') {
          terminateAnalysisWorker();
        } else {
          if (chatWorker) {
            chatWorker.terminate();
            chatWorker = null;
          }
          chatInitPromise = null;
        }
      }

      const timer = setTimeout(function () {
        if (!finished) {
          finished = true;
          cleanup();
          resetWorkerOnAbort();
          const result = finalizeLines();
          result.timedOut = true;
          resolve(result);
        }
      }, 25000);

      if (isCancelledFn) {
        cancelInterval = setInterval(function () {
          if (!finished && isCancelledFn()) {
            finished = true;
            cleanup();
            resolve(null);
          }
        }, 60);
      }

      function cleanup() {
        clearTimeout(timer);
        if (cancelInterval) clearInterval(cancelInterval);
        w.removeEventListener('message', onMsg);
        w.removeEventListener('error', onErr);
      }

      function finalizeLines(fallbackBestUci) {
        const ranks = Object.keys(pvMap)
          .map(Number)
          .sort(function (a, b) {
            return a - b;
          });
        const lines = ranks
          .map(function (rank) {
            const entry = pvMap[rank];
            const sanInfo = uciSequenceToSan(fen, entry.pvUcis, 4);
            if (!sanInfo.bestSan) return null;
            return {
              rank: rank,
              evalObj: entry.evalObj,
              bestUci: sanInfo.bestUci,
              bestSan: sanInfo.bestSan,
              from: sanInfo.from,
              to: sanInfo.to,
              pvSan: sanInfo.pvSan
            };
          })
          .filter(Boolean);

        if (lines.length === 0 && fallbackBestUci) {
          const fb = uciSequenceToSan(fen, [fallbackBestUci], 1);
          if (fb.bestSan) {
            lines.push({
              rank: 1,
              evalObj: { type: 'cp', value: 0 },
              bestUci: fb.bestUci,
              bestSan: fb.bestSan,
              from: fb.from,
              to: fb.to,
              pvSan: fb.pvSan
            });
          }
        }

        return {
          evalObj: lines[0] ? lines[0].evalObj : { type: 'cp', value: 0 },
          lines: lines,
          terminal: null
        };
      }

      function onMsg(e) {
        if (isCancelledFn && isCancelledFn()) {
          if (!finished) {
            finished = true;
            cleanup();
            resolve(null);
          }
          return;
        }

        const line = typeof e.data === 'string' ? e.data : '';
        if (line.indexOf('info ') === 0 && line.indexOf(' score ') !== -1) {
          const isBound =
            line.indexOf(' lowerbound') !== -1 || line.indexOf(' upperbound') !== -1;
          const parsedEval = parseScoreLine(line, turn);
          if (!parsedEval) return;

          const pvIdxMatch = line.match(/\bmultipv\s+(\d+)/);
          const pvIdx = pvIdxMatch ? parseInt(pvIdxMatch[1], 10) : 1;
          const depthMatch = line.match(/\bdepth\s+(\d+)/);
          const infoDepth = depthMatch ? parseInt(depthMatch[1], 10) : 0;
          const pvMatch = line.match(
            /\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?(?:\s+[a-h][1-8][a-h][1-8][qrbn]?)*)/
          );
          const pvUcis = pvMatch ? pvMatch[1].trim().split(/\s+/) : [];

          const prev = pvMap[pvIdx];
          if (isBound && prev && prev.exact && infoDepth <= prev.depth) return;

          if (!prev || infoDepth > prev.depth || (infoDepth === prev.depth && !isBound)) {
            if (infoDepth > (prev ? prev.depth : -1) && pvUcis.length === 0) {
              return;
            }
            pvMap[pvIdx] = {
              depth: infoDepth,
              exact: !isBound,
              evalObj: parsedEval,
              pvUcis: pvUcis.length > 0 ? pvUcis : prev ? prev.pvUcis : []
            };
          }
        } else if (line.indexOf('bestmove ') === 0) {
          if (!finished) {
            finished = true;
            cleanup();
            const parts = line.split(/\s+/);
            const bm = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
            resolve(finalizeLines(bm));
          }
        }
      }

      function onErr(err) {
        if (!finished) {
          finished = true;
          cleanup();
          resetWorkerOnAbort();
          reject(new Error('Erro no Stockfish 19: ' + (err.message || 'falha no worker')));
        }
      }

      w.addEventListener('message', onMsg);
      w.addEventListener('error', onErr);
      w.postMessage('position fen ' + fen);
      w.postMessage('go depth ' + searchDepth);
    });
  }

  function analyzePositionMultiPV(fen, turn, depth, multiPvCount, isCancelledFn) {
    const task = chatQueue.then(function () {
      if (isCancelledFn && isCancelledFn()) return null;
      return evaluateMultiPvOnWorker('chat', fen, turn, depth || 13, multiPvCount || 3, isCancelledFn);
    });
    chatQueue = task.catch(function () {});
    return task;
  }

  function cancelChatAnalysis() {
    chatRunId += 1;
    if (chatWorker) {
      try {
        chatWorker.postMessage('stop');
      } catch (e) {}
    }
  }

  function stripSanCheck(san) {
    return (san || '').replace(/[+#?!]+$/g, '');
  }

  function ptMoveToEnCandidates(token) {
    const clean = stripSanCheck(token);
    if (!clean) return [];

    if (/^[0oO]-[0oO]-[0oO]$/.test(clean)) return ['O-O-O'];
    if (/^[0oO]-[0oO]$/.test(clean)) return ['O-O'];

    const candidates = [clean];

    function convertPromo(str) {
      return str
        .replace(/=[Dd]$/, '=Q')
        .replace(/=[Tt]$/, '=R')
        .replace(/=[Cc]$/, '=N')
        .replace(/=[Bb]$/, '=B');
    }

    const withEnPromo = convertPromo(clean);
    if (withEnPromo !== clean) candidates.push(withEnPromo);

    const first = clean[0];
    const rest = withEnPromo.slice(1);
    const ptMap = { C: 'N', c: 'N', D: 'Q', d: 'Q', T: 'R', t: 'R', R: 'K', r: 'K', b: 'B' };
    if (ptMap[first] && rest) {
      candidates.push(ptMap[first] + rest);
    }
    return candidates;
  }

  function matchTokenToLegalMove(token, legalMoves) {
    if (!token) return null;
    const clean = stripSanCheck(token);
    if (!clean) return null;

    const castlingNorm = /^[0oO]-[0oO]-[0oO]$/.test(clean)
      ? 'O-O-O'
      : /^[0oO]-[0oO]$/.test(clean)
      ? 'O-O'
      : null;

    if (castlingNorm) {
      const castleHit = legalMoves.find(function (m) {
        return stripSanCheck(m.san) === castlingNorm;
      });
      if (castleHit) return castleHit;
    }

    const exactHit = legalMoves.find(function (m) {
      return stripSanCheck(m.san) === clean;
    });
    if (exactHit) return exactHit;

    const lower = clean.toLowerCase();
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(lower)) {
      const uciHit = legalMoves.find(function (m) {
        return m.from + m.to + (m.promotion || '') === lower;
      });
      if (uciHit) return uciHit;
    }

    const ptCandidates = ptMoveToEnCandidates(clean);
    for (let i = 0; i < ptCandidates.length; i += 1) {
      const cand = ptCandidates[i];
      const isLowerPrefix = /^[cdtrb]/.test(clean);
      if (
        isLowerPrefix &&
        (/^[a-h][1-8]$/.test(clean) || /^[a-h]x[a-h][1-8](=[a-zA-Z])?$/.test(clean))
      ) {
        continue;
      }
      const ptHit = legalMoves.find(function (m) {
        return stripSanCheck(m.san) === cand;
      });
      if (ptHit) return ptHit;
    }

    return null;
  }

  function looksLikeMoveSyntax(token) {
    const clean = stripSanCheck(token);
    if (!clean || clean.length < 2 || clean.length > 7) return false;
    if (/^[0oO]-[0oO](-[0oO])?$/.test(clean)) return true;
    if (/^[KQRBNCDT][a-h]?[1-8]?x?[a-h][1-8](=[QRBNCDT])?$/.test(clean)) return true;
    if (/^[a-h](x[a-h])?[1-8](=[QRBNCDT])?$/.test(clean)) return true;
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(clean)) return true;
    return false;
  }

  function tokenizeMoveText(text) {
    return String(text || '')
      .replace(/[«»"'`*()[\]{}]/g, ' ')
      .split(/\s+/)
      .map(function (t) {
        return t.replace(/^\d+\.{1,3}/, '').replace(/[,.;:!?]+$/g, '');
      })
      .filter(Boolean);
  }

  function findMovesInText(text, fen) {
    if (!text || !fen || typeof global.Chess !== 'function') return [];
    const chess = new global.Chess(fen);
    const legalMoves = chess.moves({ verbose: true });
    const found = [];
    const seen = new Set();

    const lowerText = text.toLowerCase();
    if (/roque\s+(grande|longo)/.test(lowerText)) {
      const m = matchTokenToLegalMove('O-O-O', legalMoves);
      if (m && !seen.has(m.san)) {
        seen.add(m.san);
        found.push(m);
      }
    }
    if (/roque\s+(curto|pequeno)/.test(lowerText)) {
      const m = matchTokenToLegalMove('O-O', legalMoves);
      if (m && !seen.has(m.san)) {
        seen.add(m.san);
        found.push(m);
      }
    }

    const tokens = tokenizeMoveText(text);
    tokens.forEach(function (tok) {
      const m = matchTokenToLegalMove(tok, legalMoves);
      if (m && !seen.has(m.san)) {
        seen.add(m.san);
        found.push(m);
      }
    });

    return found;
  }

  function extractAlternativeMoveFromQuestion(question, fen) {
    if (!question || !fen || typeof global.Chess !== 'function') return null;
    const chess = new global.Chess(fen);
    const legalMoves = chess.moves({ verbose: true });

    const lowerText = question.toLowerCase();
    if (/roque\s+(grande|longo)/.test(lowerText)) {
      const mLong = matchTokenToLegalMove('O-O-O', legalMoves);
      if (mLong) {
        const sim = new global.Chess(fen);
        sim.move(mLong.san);
        return {
          legal: true,
          move: mLong,
          rawToken: 'O-O-O',
          fenAfter: sim.fen(),
          turnAfter: sim.turn()
        };
      }
      return { legal: false, rawToken: 'O-O-O' };
    }
    if (/roque\s+(curto|pequeno)/.test(lowerText)) {
      const mShort = matchTokenToLegalMove('O-O', legalMoves);
      if (mShort) {
        const sim = new global.Chess(fen);
        sim.move(mShort.san);
        return {
          legal: true,
          move: mShort,
          rawToken: 'O-O',
          fenAfter: sim.fen(),
          turnAfter: sim.turn()
        };
      }
      return { legal: false, rawToken: 'O-O' };
    }

    const tokens = tokenizeMoveText(question);
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      const hit = matchTokenToLegalMove(tok, legalMoves);
      if (hit) {
        const sim = new global.Chess(fen);
        sim.move(hit.san);
        return {
          legal: true,
          move: hit,
          rawToken: tok,
          fenAfter: sim.fen(),
          turnAfter: sim.turn()
        };
      }
    }

    const POSITIONAL_SQUARE_PREVS = new Set([
      'casa',
      'casas',
      'coluna',
      'diagonal',
      'em',
      'na',
      'no',
      'de',
      'da',
      'do',
      'pela',
      'pelo'
    ]);
    const MOVE_ACTION_RE =
      /\b(jogar|jogasse|jogue|jogo|fazer|fizesse|avançar|avancar|mover|movesse|tentar|tentasse)\b/i;

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (!looksLikeMoveSyntax(tok)) continue;

      const cleanTok = stripSanCheck(tok);
      if (/^[a-h][1-8]$/.test(cleanTok)) {
        const prevTok = i > 0 ? tokens[i - 1].toLowerCase() : '';
        if (POSITIONAL_SQUARE_PREVS.has(prevTok)) continue;
        if (!MOVE_ACTION_RE.test(question) && !/\be\s+se\b/i.test(question)) continue;
      }

      return { legal: false, rawToken: tok };
    }

    return null;
  }

  async function analyzeForChat(fen, turn, question) {
    chatRunId += 1;
    const myChatRunId = chatRunId;
    const isCancelled = function () {
      return myChatRunId !== chatRunId;
    };

    const current = await analyzePositionMultiPV(fen, turn, 13, 3, isCancelled);
    if (!current || isCancelled()) return null;
    const altCandidate = extractAlternativeMoveFromQuestion(question, fen);

    if (!altCandidate) {
      return { current: current, alternative: null };
    }

    if (!altCandidate.legal) {
      return {
        current: current,
        alternative: {
          legal: false,
          rawToken: altCandidate.rawToken
        }
      };
    }

    const afterAlt = await analyzePositionMultiPV(
      altCandidate.fenAfter,
      altCandidate.turnAfter,
      13,
      1,
      isCancelled
    );
    if (!afterAlt || isCancelled()) return null;

    const bestReply = afterAlt.lines && afterAlt.lines[0] ? afterAlt.lines[0] : null;
    return {
      current: current,
      alternative: {
        legal: true,
        rawToken: altCandidate.rawToken,
        san: altCandidate.move.san,
        from: altCandidate.move.from,
        to: altCandidate.move.to,
        evalAfter: afterAlt.evalObj,
        terminal: afterAlt.terminal,
        replySan: bestReply ? bestReply.bestSan : null,
        replyFrom: bestReply ? bestReply.from : null,
        replyTo: bestReply ? bestReply.to : null,
        pvSan: bestReply ? bestReply.pvSan : []
      }
    };
  }

  function countMaterialFor(chess, color) {
    const board = chess.board();
    let total = 0;
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const sq = board[r][c];
        if (!sq) continue;
        const val = PIECE_VALUES[sq.type] || 0;
        total += sq.color === color ? val : -val;
      }
    }
    return total;
  }

  function getNetHangingBySquare(fen, sideColor) {
    const hanging = {};
    if (typeof global.Chess !== 'function' || !fen) return hanging;

    const parts = fen.split(' ');
    if (parts.length < 2) return hanging;
    const oppColor = sideColor === 'w' ? 'b' : 'w';
    const oppFen =
      parts[1] === oppColor
        ? fen
        : [parts[0], oppColor, parts[2] || '-', '-', '0', parts[5] || '1'].join(' ');

    let oppChess;
    try {
      oppChess = new global.Chess(oppFen);
    } catch (e) {
      return hanging;
    }

    const oppMoves = oppChess.moves({ verbose: true });
    for (let i = 0; i < oppMoves.length; i += 1) {
      const oppMove = oppMoves[i];
      if (!oppMove.captured || oppMove.captured === 'p') continue;

      const oppGain = PIECE_VALUES[oppMove.captured] || 0;
      const simAfterOpp = new global.Chess(oppFen);
      const applied = simAfterOpp.move(oppMove);
      if (!applied) continue;

      let bestRecapVal = 0;
      const moverRecaps = simAfterOpp.moves({ verbose: true });
      for (let j = 0; j < moverRecaps.length; j += 1) {
        const recap = moverRecaps[j];
        if (recap.to === oppMove.to && recap.captured) {
          bestRecapVal = PIECE_VALUES[oppMove.piece] || 0;
          break;
        }
      }

      const sqLoss = oppGain - bestRecapVal;
      if (sqLoss > (hanging[oppMove.to] || 0)) {
        hanging[oppMove.to] = sqLoss;
      }
    }

    return hanging;
  }

  function isBrilliantSacrifice(chessBefore, fenAfter, moveUci, moverColor) {
    if (typeof global.Chess !== 'function' || !chessBefore || !fenAfter) return false;
    if (moveUci && moveUci.length > 4) return false;

    const chessAfter = new global.Chess(fenAfter);
    const gainOnMove = countMaterialFor(chessAfter, moverColor) - countMaterialFor(chessBefore, moverColor);
    const moveTo = moveUci ? moveUci.slice(2, 4) : null;

    const preHanging = getNetHangingBySquare(chessBefore.fen(), moverColor);
    const postHanging = getNetHangingBySquare(fenAfter, moverColor);

    const squares = Object.keys(postHanging);
    for (let i = 0; i < squares.length; i += 1) {
      const sq = squares[i];
      const lossAfter = postHanging[sq] - Math.max(0, gainOnMove);
      const lossBefore = preHanging[sq] || 0;
      if (lossAfter >= 2 && (sq === moveTo || postHanging[sq] > lossBefore)) {
        return true;
      }
    }

    return false;
  }

  function classifyMove(ctx) {
    const winDrop = ctx.winDrop;
    const isEngineBest = ctx.isEngineBest;

    if (ctx.isBookMove && winDrop <= 15) {
      return { key: 'livro', label: 'Livro', symbol: 'L' };
    }
    if (ctx.legalMoveCount === 1) {
      return { key: 'forcado', label: 'Forçado', symbol: '□' };
    }

    if (
      (isEngineBest || winDrop <= 1.5) &&
      ctx.pAfterForMover >= 35 &&
      ctx.pBeforeForMover < 92 &&
      ctx.isSacrifice
    ) {
      return { key: 'brilhante', label: 'Brilhante', symbol: '!!' };
    }

    if (
      (isEngineBest || winDrop <= 0.5) &&
      ctx.secondGap !== null &&
      ctx.secondGap >= 10 &&
      ctx.pAfterForMover >= 25 &&
      ctx.pBeforeForMover < 92
    ) {
      return { key: 'otimo', label: 'Ótimo', symbol: '!' };
    }

    if (isEngineBest || winDrop <= 0.5) {
      return { key: 'melhor', label: 'Melhor', symbol: '★' };
    }
    if (winDrop <= 2.5) {
      return { key: 'excelente', label: 'Excelente', symbol: '' };
    }
    if (winDrop <= 5) {
      return { key: 'bom', label: 'Bom', symbol: '' };
    }
    if (winDrop <= 10) {
      return { key: 'imprecisao', label: 'Imprecisão', symbol: '?!' };
    }
    if (winDrop >= 12 && ctx.pBeforeForMover >= 78 && ctx.pAfterForMover >= 45) {
      return { key: 'chance_perdida', label: 'Chance Perdida', symbol: '×' };
    }
    if (winDrop <= 18) {
      return { key: 'erro', label: 'Erro', symbol: '?' };
    }
    return { key: 'capivara', label: 'Capivara', symbol: '??' };
  }

  function computeMoveAccuracy(winDrop) {
    if (winDrop <= 0) return 100;
    const acc = 103.1668 * Math.exp(-0.04354 * winDrop) - 3.1669;
    return Math.max(0, Math.min(100, acc));
  }

  function buildGameReview(positions, evals, bestMoves, secondEvals) {
    const winProb = ChessApp.board.winProbabilityWhite;
    const opening =
      ChessApp.openings && typeof ChessApp.openings.findOpening === 'function'
        ? ChessApp.openings.findOpening(positions)
        : null;
    const bookPlies = opening ? opening.bookPlies : 0;

    const allReviews = [];
    const reviewsByPly = {};
    const badgeMap = {};

    for (let ply = 1; ply < positions.length; ply += 1) {
      const posBefore = positions[ply - 1];
      const posAfter = positions[ply];
      const evalBefore = evals[ply - 1] || { type: 'cp', value: 0 };
      const evalAfter = evals[ply] || { type: 'cp', value: 0 };
      const secondEval = Array.isArray(secondEvals) ? secondEvals[ply - 1] || null : null;
      const bestUci = bestMoves[ply - 1] || null;

      const pBeforeWhite = winProb(evalBefore);
      const pAfterWhite = winProb(evalAfter);
      const mover = posBefore.turn;
      const pBeforeForMover = mover === 'w' ? pBeforeWhite : 100 - pBeforeWhite;
      const pAfterForMover = mover === 'w' ? pAfterWhite : 100 - pAfterWhite;
      const winDrop = Math.max(0, pBeforeForMover - pAfterForMover);

      let secondGap = null;
      if (secondEval) {
        const pSecondWhite = winProb(secondEval);
        const pSecondForMover = mover === 'w' ? pSecondWhite : 100 - pSecondWhite;
        secondGap = pBeforeForMover - pSecondForMover;
      }

      let legalMoveCount = 2;
      let chessBefore = null;
      if (typeof global.Chess === 'function') {
        try {
          chessBefore = new global.Chess(posBefore.fen);
          legalMoveCount = chessBefore.moves().length;
        } catch (e) {}
      }

      const isEngineBest = Boolean(bestUci && posAfter.uci && posAfter.uci === bestUci);
      const isBookMove = ply <= bookPlies;
      const canCheckSacrifice =
        Boolean(bestUci) &&
        chessBefore &&
        !isBookMove &&
        legalMoveCount > 1 &&
        (isEngineBest || winDrop <= 1.5) &&
        pAfterForMover >= 35 &&
        pBeforeForMover < 92;
      const isSacrifice = canCheckSacrifice
        ? isBrilliantSacrifice(chessBefore, posAfter.fen, posAfter.uci, mover)
        : false;

      const severity = classifyMove({
        winDrop: winDrop,
        isEngineBest: isEngineBest,
        isBookMove: isBookMove,
        legalMoveCount: legalMoveCount,
        pBeforeForMover: pBeforeForMover,
        pAfterForMover: pAfterForMover,
        secondGap: secondGap,
        isSacrifice: isSacrifice
      });

      let bestDetails = { san: posAfter.san, from: posAfter.from, to: posAfter.to };
      if (bestUci && bestUci.length >= 4 && chessBefore) {
        const from = bestUci.slice(0, 2);
        const to = bestUci.slice(2, 4);
        const promotion = bestUci.length > 4 ? bestUci[4] : undefined;
        const moveObj = chessBefore.move({ from: from, to: to, promotion: promotion });
        bestDetails = {
          san: moveObj ? moveObj.san : bestUci,
          from: from,
          to: to
        };
      } else if (bestUci) {
        bestDetails = uciToMoveDetails(posBefore.fen, bestUci);
      }
      const isMistake = MISTAKE_KEYS.has(severity.key);

      const review = {
        ply: ply,
        moveNumber: posAfter.moveNumber,
        moverColor: mover,
        playedSan: posAfter.san,
        playedFrom: posAfter.from,
        playedTo: posAfter.to,
        playedUci: posAfter.uci,
        bestSan: bestDetails.san,
        bestFrom: bestDetails.from,
        bestTo: bestDetails.to,
        bestUci: bestUci,
        fenBefore: posBefore.fen,
        evalBefore: evalBefore,
        evalAfter: evalAfter,
        winDrop: winDrop,
        accuracy: computeMoveAccuracy(winDrop),
        severity: severity,
        isMistake: isMistake,
        isCritical: false
      };

      allReviews.push(review);
      reviewsByPly[ply] = review;
      if (HIGHLIGHT_BADGE_KEYS.has(severity.key)) {
        badgeMap[ply] = severity;
      }
    }

    ['w', 'b'].forEach(function (color) {
      allReviews
        .filter(function (r) {
          return r.moverColor === color && r.isMistake;
        })
        .sort(function (a, b) {
          return b.winDrop - a.winDrop;
        })
        .slice(0, 5)
        .forEach(function (r) {
          r.isCritical = true;
        });
    });

    return {
      allReviews: allReviews,
      reviewsByPly: reviewsByPly,
      badgeMap: badgeMap,
      opening: opening
    };
  }

  async function analyzeGame(positions, depth, callbacks) {
    currentRunId += 1;
    const myRunId = currentRunId;
    const onProgress = (callbacks && callbacks.onProgress) || function () {};
    const onComplete = (callbacks && callbacks.onComplete) || function () {};
    const onError = (callbacks && callbacks.onError) || function () {};

    const isCancelled = function () {
      return myRunId !== currentRunId;
    };

    try {
      let w = await ensureWorker('analysis');
      if (isCancelled()) return;
      w.postMessage('ucinewgame');
      if (!(await waitForReady(w, isCancelled))) return;
    } catch (err) {
      if (!isCancelled()) {
        onError(err);
      }
      return;
    }

    if (isCancelled()) return;

    const total = positions.length;
    const evals = new Array(total).fill(null);
    const bestMoves = new Array(total).fill(null);
    const secondEvals = new Array(total).fill(null);

    try {
      for (let i = 0; i < total; i += 1) {
        if (isCancelled()) return;

        const pos = positions[i];
        const res = await evaluateMultiPvOnWorker(
          'analysis',
          pos.fen,
          pos.turn,
          depth,
          2,
          isCancelled
        );
        if (!res || isCancelled()) return;

        if (res.timedOut) {
          const wNext = await ensureWorker('analysis');
          if (isCancelled()) return;
          wNext.postMessage('ucinewgame');
          if (!(await waitForReady(wNext, isCancelled))) return;
        }

        evals[i] = res.lines && res.lines[0] ? res.evalObj : res.terminal ? res.evalObj : null;
        bestMoves[i] = res.lines && res.lines[0] ? res.lines[0].bestUci : null;
        secondEvals[i] = res.lines && res.lines[1] ? res.lines[1].evalObj : null;

        onProgress({
          completed: i + 1,
          total: total,
          ply: i,
          evals: evals,
          bestMoves: bestMoves,
          secondEvals: secondEvals
        });
      }

      if (isCancelled()) return;
      const result = buildGameReview(positions, evals, bestMoves, secondEvals);
      onComplete({
        evals: evals,
        bestMoves: bestMoves,
        secondEvals: secondEvals,
        allReviews: result.allReviews,
        reviewsByPly: result.reviewsByPly,
        badgeMap: result.badgeMap,
        opening: result.opening,
        depth: depth
      });
    } catch (err) {
      if (!isCancelled()) {
        onError(err);
      }
    }
  }

  function cancelAnalysis() {
    currentRunId += 1;
    terminateAnalysisWorker();
  }

  ChessApp.engine = {
    analyzeGame,
    buildGameReview,
    cancelAnalysis,
    cancelChatAnalysis,
    analyzePositionMultiPV,
    extractAlternativeMoveFromQuestion,
    findMovesInText,
    analyzeForChat
  };
})(window);
