/**
 * openings.js
 * Catálogo compacto de aberturas (ECO) por sequência UCI para identificar
 * a abertura jogada e classificar lances iniciais de livro.
 */
(function (global) {
  'use strict';

  const ChessApp = (global.ChessApp = global.ChessApp || {});

  const OPENINGS = [
    // Flanco / Irregulares (A00 - A39)
    { uci: 'b1c3', eco: 'A00', name: 'Abertura Dunst' },
    { uci: 'g2g3', eco: 'A00', name: 'Abertura Benko' },
    { uci: 'b2b3', eco: 'A01', name: 'Ataque Nimzo-Larsen' },
    { uci: 'f2f4', eco: 'A02', name: 'Abertura Bird' },
    { uci: 'f2f4 d7d5', eco: 'A03', name: 'Abertura Bird Clássica' },
    { uci: 'g1f3', eco: 'A04', name: 'Abertura Réti' },
    { uci: 'g1f3 g8f6', eco: 'A05', name: 'Abertura Réti Simétrica' },
    { uci: 'g1f3 d7d5', eco: 'A06', name: 'Abertura Réti' },
    { uci: 'g1f3 d7d5 g2g3', eco: 'A07', name: 'Ataque Índio do Rei' },
    { uci: 'g1f3 d7d5 c2c4', eco: 'A09', name: 'Gambito Réti' },
    { uci: 'c2c4', eco: 'A10', name: 'Abertura Inglesa' },
    { uci: 'c2c4 c7c6', eco: 'A11', name: 'Inglesa: Defesa Caro-Kann' },
    { uci: 'c2c4 e7e6', eco: 'A13', name: 'Inglesa: Sistema Agincourt' },
    { uci: 'c2c4 g8f6 b1c3 e7e6', eco: 'A17', name: 'Inglesa: Defesa Ouriço' },
    { uci: 'c2c4 e7e5', eco: 'A20', name: 'Inglesa: Siciliana Invertida' },
    { uci: 'c2c4 e7e5 b1c3', eco: 'A21', name: 'Inglesa: Siciliana Invertida' },
    { uci: 'c2c4 e7e5 b1c3 g8f6', eco: 'A22', name: 'Inglesa: Dois Cavalos' },
    { uci: 'c2c4 e7e5 b1c3 b8c6 g2g3 g7g6', eco: 'A26', name: 'Inglesa: Sistema Botvinnik' },
    { uci: 'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6', eco: 'A28', name: 'Inglesa: Quatro Cavalos' },
    { uci: 'c2c4 c7c5', eco: 'A30', name: 'Inglesa Simétrica' },
    { uci: 'c2c4 c7c5 b1c3 b8c6', eco: 'A34', name: 'Inglesa Simétrica' },
    { uci: 'c2c4 c7c5 g1f3 g8f6 d2d4 c5d4 f3d4', eco: 'A33', name: 'Inglesa Simétrica: Tarrasch' },

    // Semifechadas & Índias (A40 - A99)
    { uci: 'd2d4', eco: 'A40', name: 'Abertura do Peão da Dama' },
    { uci: 'd2d4 b7b6', eco: 'A40', name: 'Defesa Inglesa' },
    { uci: 'd2d4 d7d6', eco: 'A41', name: 'Defesa Moderna / Wade' },
    { uci: 'd2d4 c7c5', eco: 'A43', name: 'Benoni Antiga' },
    { uci: 'd2d4 g8f6', eco: 'A45', name: 'Defesa Índia' },
    { uci: 'd2d4 g8f6 c1g5', eco: 'A45', name: 'Ataque Trompowsky' },
    { uci: 'd2d4 g8f6 g1f3 e7e6 c1g5', eco: 'A46', name: 'Ataque Torre' },
    { uci: 'd2d4 g8f6 c2c4 e7e6', eco: 'A50', name: 'Defesa Índia da Dama / Nimzo' },
    { uci: 'd2d4 g8f6 c2c4 e7e5', eco: 'A51', name: 'Gambito Budapeste' },
    { uci: 'd2d4 g8f6 c2c4 d7d6', eco: 'A53', name: 'Defesa Índia Antiga' },
    { uci: 'd2d4 g8f6 c2c4 c7c5 d4d5', eco: 'A56', name: 'Defesa Benoni' },
    { uci: 'd2d4 g8f6 c2c4 c7c5 d4d5 b7b5', eco: 'A57', name: 'Gambito Benko' },
    { uci: 'd2d4 g8f6 c2c4 c7c5 d4d5 e7e6 b1c3 e6d5 c4d5 d7d6', eco: 'A60', name: 'Benoni Moderna' },
    { uci: 'd2d4 f7f5', eco: 'A80', name: 'Defesa Holandesa' },
    { uci: 'd2d4 f7f5 c2c4 g8f6 g2g3 g7g6', eco: 'A86', name: 'Holandesa Leningrado' },
    { uci: 'd2d4 f7f5 c2c4 g8f6 g2g3 e7e6 f1g2 f8e7', eco: 'A90', name: 'Holandesa Stonewall' },

    // Semiaertas (B00 - B99)
    { uci: 'e2e4', eco: 'B00', name: 'Abertura do Peão do Rei' },
    { uci: 'e2e4 b8c6', eco: 'B00', name: 'Defesa Nimzowitsch' },
    { uci: 'e2e4 d7d5', eco: 'B01', name: 'Defesa Escandinava' },
    { uci: 'e2e4 d7d5 e4d5 d8d5', eco: 'B01', name: 'Escandinava: Dama em d5' },
    { uci: 'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5', eco: 'B01', name: 'Escandinava: Variante Clássica' },
    { uci: 'e2e4 d7d5 e4d5 g8f6', eco: 'B01', name: 'Escandinava Moderna' },
    { uci: 'e2e4 g8f6', eco: 'B02', name: 'Defesa Alekhine' },
    { uci: 'e2e4 g8f6 e4e5 f6d5 d2d4 d7d6', eco: 'B03', name: 'Alekhine: Variante Quatro Peões' },
    { uci: 'e2e4 g7g6', eco: 'B06', name: 'Defesa Moderna' },
    { uci: 'e2e4 d7d6 d2d4 g8f6 b1c3', eco: 'B07', name: 'Defesa Pirc' },
    { uci: 'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4', eco: 'B09', name: 'Defesa Pirc: Ataque Austríaco' },
    { uci: 'e2e4 c7c6', eco: 'B10', name: 'Defesa Caro-Kann' },
    { uci: 'e2e4 c7c6 d2d4 d7d5', eco: 'B12', name: 'Defesa Caro-Kann Clássica' },
    { uci: 'e2e4 c7c6 d2d4 d7d5 e4e5', eco: 'B12', name: 'Caro-Kann: Variante do Avanço' },
    { uci: 'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5', eco: 'B13', name: 'Caro-Kann: Variante das Trocas' },
    { uci: 'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 c2c4', eco: 'B14', name: 'Caro-Kann: Ataque Panov' },
    { uci: 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5', eco: 'B18', name: 'Caro-Kann: Variante Clássica' },
    { uci: 'e2e4 c7c5', eco: 'B20', name: 'Defesa Siciliana' },
    { uci: 'e2e4 c7c5 f2f4', eco: 'B21', name: 'Siciliana: Ataque Grand Prix' },
    { uci: 'e2e4 c7c5 c2c3', eco: 'B22', name: 'Siciliana: Alapin' },
    { uci: 'e2e4 c7c5 b1c3', eco: 'B23', name: 'Siciliana Fechada' },
    { uci: 'e2e4 c7c5 g1f3 b8c6', eco: 'B30', name: 'Defesa Siciliana' },
    { uci: 'e2e4 c7c5 g1f3 b8c6 f1b5', eco: 'B30', name: 'Siciliana: Rossolimo' },
    { uci: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4', eco: 'B32', name: 'Siciliana Aberta' },
    { uci: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5', eco: 'B33', name: 'Siciliana Sveshnikov' },
    { uci: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6', eco: 'B35', name: 'Siciliana Dragão Acelerado' },
    { uci: 'e2e4 c7c5 g1f3 e7e6', eco: 'B40', name: 'Siciliana: Variante Francesa' },
    { uci: 'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6', eco: 'B41', name: 'Siciliana Kan' },
    { uci: 'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6', eco: 'B45', name: 'Siciliana Taimanov' },
    { uci: 'e2e4 c7c5 g1f3 d7d6 f1b5', eco: 'B51', name: 'Siciliana: Ataque Canal-Sokolsky' },
    { uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 b8c6', eco: 'B56', name: 'Siciliana Clássica' },
    { uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6', eco: 'B70', name: 'Siciliana Dragão' },
    { uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e6', eco: 'B80', name: 'Siciliana Scheveningen' },
    { uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6', eco: 'B90', name: 'Siciliana Najdorf' },
    { uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1g5', eco: 'B96', name: 'Siciliana Najdorf: Bg5' },

    // Francesa & Abertas (C00 - C99)
    { uci: 'e2e4 e7e6', eco: 'C00', name: 'Defesa Francesa' },
    { uci: 'e2e4 e7e6 d2d4 d7d5', eco: 'C00', name: 'Defesa Francesa' },
    { uci: 'e2e4 e7e6 d2d4 d7d5 e4d5 e6d5', eco: 'C01', name: 'Francesa: Variante das Trocas' },
    { uci: 'e2e4 e7e6 d2d4 d7d5 e4e5', eco: 'C02', name: 'Francesa: Variante do Avanço' },
    { uci: 'e2e4 e7e6 d2d4 d7d5 b1d2', eco: 'C03', name: 'Francesa Tarrasch' },
    { uci: 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6', eco: 'C11', name: 'Francesa Clássica' },
    { uci: 'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4', eco: 'C15', name: 'Francesa Winawer' },
    { uci: 'e2e4 e7e5', eco: 'C20', name: 'Abertura do Peão do Rei' },
    { uci: 'e2e4 e7e5 d2d4 e5d4', eco: 'C21', name: 'Abertura do Centro' },
    { uci: 'e2e4 e7e5 f1c4', eco: 'C23', name: 'Abertura do Bispo' },
    { uci: 'e2e4 e7e5 b1c3', eco: 'C25', name: 'Abertura Vienense' },
    { uci: 'e2e4 e7e5 f2f4', eco: 'C30', name: 'Gambito do Rei' },
    { uci: 'e2e4 e7e5 f2f4 e5f4', eco: 'C33', name: 'Gambito do Rei Aceito' },
    { uci: 'e2e4 e7e5 g1f3 d7d6', eco: 'C41', name: 'Defesa Philidor' },
    { uci: 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4', eco: 'C41', name: 'Defesa Philidor: Ataque Opera' },
    { uci: 'e2e4 e7e5 g1f3 g8f6', eco: 'C42', name: 'Defesa Petrov' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 d2d4', eco: 'C44', name: 'Abertura Escocesa' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4', eco: 'C45', name: 'Escocesa Clássica' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 b1c3 g8f6', eco: 'C47', name: 'Abertura dos Quatro Cavalos' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4', eco: 'C50', name: 'Abertura Italiana' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', eco: 'C50', name: 'Giuoco Piano' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4', eco: 'C51', name: 'Gambito Evans' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4', eco: 'C54', name: 'Italiana: Giuoco Piano Principal' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6', eco: 'C55', name: 'Defesa dos Dois Cavalos' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5', eco: 'C57', name: 'Dois Cavalos: Fegatello / Fried Liver' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5', eco: 'C60', name: 'Ruy Lopez (Espanhola)' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6', eco: 'C65', name: 'Ruy Lopez: Defesa Berlim' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6', eco: 'C70', name: 'Ruy Lopez: Defesa Morphy' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1', eco: 'C84', name: 'Ruy Lopez Fechada' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f6e4', eco: 'C80', name: 'Ruy Lopez Aberta' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7', eco: 'C88', name: 'Ruy Lopez Fechada' },
    { uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8', eco: 'C92', name: 'Ruy Lopez: Variante Principal' },

    // Gambito da Dama & Eslava (D00 - D99)
    { uci: 'd2d4 d7d5', eco: 'D00', name: 'Abertura do Peão da Dama' },
    { uci: 'd2d4 d7d5 c1f4', eco: 'D02', name: 'Sistema Londres' },
    { uci: 'd2d4 d7d5 g1f3 g8f6 c1f4', eco: 'D02', name: 'Sistema Londres' },
    { uci: 'd2d4 d7d5 c2c4', eco: 'D06', name: 'Gambito da Dama' },
    { uci: 'd2d4 d7d5 c2c4 e7e5', eco: 'D08', name: 'Contragambito Albin' },
    { uci: 'd2d4 d7d5 c2c4 c7c6', eco: 'D10', name: 'Defesa Eslava' },
    { uci: 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4', eco: 'D15', name: 'Eslava Principal' },
    { uci: 'd2d4 d7d5 c2c4 d5c4', eco: 'D20', name: 'Gambito da Dama Aceito' },
    { uci: 'd2d4 d7d5 c2c4 e7e6', eco: 'D30', name: 'Gambito da Dama Recusado' },
    { uci: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5', eco: 'D35', name: 'Gambito da Dama Recusado: Clássica' },
    { uci: 'd2d4 d7d5 c2c4 e7e6 b1c3 c7c6', eco: 'D43', name: 'Defesa Semieslava' },
    { uci: 'd2d4 d7d5 c2c4 e7e6 b1c3 c7c5', eco: 'D32', name: 'Defesa Tarrasch' },
    { uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5', eco: 'D80', name: 'Defesa Grünfeld' },
    { uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4', eco: 'D85', name: 'Grünfeld: Troca' },

    // Índias (E00 - E99)
    { uci: 'd2d4 g8f6 c2c4 e7e6 g2g3', eco: 'E01', name: 'Abertura Catalã' },
    { uci: 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6', eco: 'E12', name: 'Defesa Índia da Dama' },
    { uci: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4', eco: 'E20', name: 'Defesa Nimzo-Índia' },
    { uci: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3', eco: 'E40', name: 'Nimzo-Índia Rubinstein' },
    { uci: 'd2d4 g8f6 c2c4 g7g6', eco: 'E60', name: 'Defesa Índia do Rei' },
    { uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6', eco: 'E70', name: 'Índia do Rei Clássica' },
    { uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 f2f3', eco: 'E80', name: 'Índia do Rei Sämisch' },
    { uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5', eco: 'E92', name: 'Índia do Rei Principal' }
  ];

  const OPENING_BY_LINE = new Map();
  OPENINGS.forEach(function (entry) {
    OPENING_BY_LINE.set(entry.uci, entry);
  });

  const STANDARD_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

  /**
   * Encontra a abertura mais específica correspondente ao prefixo UCI da partida.
   */
  function findOpening(positions) {
    if (!Array.isArray(positions) || positions.length <= 1) return null;
    const startFen = positions[0] && positions[0].fen;
    if (!startFen || startFen.split(' ')[0] !== STANDARD_PLACEMENT) return null;

    const ucis = [];
    const maxCheck = Math.min(positions.length - 1, 20);
    let bestMatch = null;
    let bestPlies = 0;

    for (let ply = 1; ply <= maxCheck; ply += 1) {
      const pos = positions[ply];
      if (!pos || !pos.uci) break;
      ucis.push(pos.uci);
      const line = ucis.join(' ');
      const hit = OPENING_BY_LINE.get(line);
      if (hit) {
        bestMatch = hit;
        bestPlies = ply;
      }
    }

    if (!bestMatch) return null;
    return {
      eco: bestMatch.eco,
      name: bestMatch.name,
      bookPlies: bestPlies
    };
  }

  ChessApp.openings = {
    OPENINGS,
    findOpening
  };
})(window);
