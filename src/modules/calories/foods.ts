/**
 * Common foods, values for 100 g: name, kcal, carbohydrates, protein and fat (g).
 * Traces and unmeasured amounts are zero. Copied from the sources, never estimated.
 */
type Row = [name: string, kcal: number, carbs: number, protein: number, fat: number]

/** TACO, Tabela Brasileira de Composição de Alimentos, 4th edition (NEPA/UNICAMP, 2011). Free to reproduce if the source is cited. */
const TACO: Row[] = [
  ['Abacate', 96, 6, 1.2, 8.4],
  ['Abacaxi', 48, 12.3, 0.9, 0.1],
  ['Abóbora cabotiá cozida', 48, 10.8, 1.4, 0.7],
  ['Abóbora cabotiá crua', 39, 8.4, 1.7, 0.5],
  ['Abobrinha cozida', 15, 3, 1.1, 0.2],
  ['Abobrinha crua', 19, 4.3, 1.1, 0.1],
  ['Açaí com xarope de guaraná', 110, 21.5, 0.7, 3.7],
  ['Açaí, polpa congelada', 58, 6.2, 0.8, 3.9],
  ['Acelga crua', 21, 4.6, 1.4, 0.1],
  ['Acém cozido', 215, 0, 27.3, 10.9],
  ['Acém cru', 144, 0, 20.8, 6.1],
  ['Achocolatado em pó', 401, 91.2, 4.2, 2.2],
  ['Açúcar mascavo', 369, 94.5, 0.8, 0.1],
  ['Açúcar refinado', 387, 99.5, 0.3, 0],
  ['Agrião cru', 17, 2.3, 2.7, 0.2],
  ['Água de coco', 22, 5.3, 0, 0],
  ['Alcatra crua', 163, 0, 21.6, 7.8],
  ['Alcatra grelhada', 241, 0, 31.9, 11.6],
  ['Alface americana', 9, 1.7, 0.6, 0.1],
  ['Alface crespa', 11, 1.7, 1.3, 0.2],
  ['Alho cru', 113, 23.9, 7, 0.2],
  ['Almôndega frita', 272, 14.3, 18.2, 15.8],
  ['Ameixa', 53, 13.9, 0.8, 0],
  ['Amêndoa torrada salgada', 581, 29.5, 18.6, 47.3],
  ['Amendoim cru', 544, 20.3, 27.2, 43.9],
  ['Amendoim torrado salgado', 606, 18.7, 22.5, 54],
  ['Amido de milho', 361, 87.1, 0.6, 0],
  ['Apresuntado', 129, 2.9, 13.5, 6.7],
  ['Arroz branco cozido', 128, 28.1, 2.5, 0.2],
  ['Arroz branco cru', 358, 78.8, 7.2, 0.3],
  ['Arroz integral cozido', 124, 25.8, 2.6, 1],
  ['Arroz integral cru', 360, 77.5, 7.3, 1.9],
  ['Atum em óleo', 166, 0, 26.2, 6],
  ['Aveia em flocos', 394, 66.6, 13.9, 8.5],
  ['Azeite de oliva', 884, 0, 0, 100],
  ['Azeitona verde', 137, 4.1, 0.9, 14.2],
  ['Bacalhau refogado', 140, 1.2, 24, 3.6],
  ['Baião de dois', 136, 20.4, 6.2, 3.2],
  ['Banana-da-terra crua', 128, 33.7, 1.4, 0.2],
  ['Banana-maçã', 87, 22.3, 1.8, 0.1],
  ['Banana-nanica', 92, 23.8, 1.4, 0.1],
  ['Banana-prata', 98, 26, 1.3, 0.1],
  ['Batata chips', 543, 51.2, 5.6, 36.6],
  ['Batata cozida', 52, 11.9, 1.2, 0],
  ['Batata crua', 64, 14.7, 1.8, 0],
  ['Batata frita', 267, 35.6, 5, 13.1],
  ['Batata sauté', 68, 14.1, 1.3, 0.9],
  ['Batata-doce cozida', 77, 18.4, 0.6, 0.1],
  ['Batata-doce crua', 118, 28.2, 1.3, 0.1],
  ['Berinjela cozida', 19, 4.5, 0.7, 0.1],
  ['Berinjela crua', 20, 4.4, 1.2, 0.1],
  ['Beterraba cozida', 32, 7.2, 1.3, 0.1],
  ['Beterraba crua', 49, 11.1, 1.9, 0.1],
  ['Bife à milanesa (contrafilé)', 352, 12.2, 20.6, 24],
  ['Biscoito cream cracker', 432, 68.7, 10.1, 14.4],
  ['Biscoito maisena', 443, 75.2, 8.1, 12],
  ['Biscoito recheado de chocolate', 472, 70.5, 6.4, 19.6],
  ['Bisteca de porco crua', 164, 0, 21.5, 8],
  ['Bisteca de porco grelhada', 280, 0, 28.9, 17.4],
  ['Bolo de chocolate pronto', 410, 54.7, 6.2, 18.5],
  ['Bolo de milho pronto', 311, 45.1, 4.8, 12.4],
  ['Brócolis cozido', 25, 4.4, 2.1, 0.5],
  ['Brócolis cru', 25, 4, 3.6, 0.3],
  ['Café sem açúcar', 9, 1.5, 0.7, 0.1],
  ['Caju', 43, 10.3, 1, 0.3],
  ['Caldo de cana', 65, 18.2, 0, 0],
  ['Camarão cozido', 90, 0, 19, 1],
  ['Camarão cru', 47, 0, 10, 0.5],
  ['Canjica branca crua', 358, 78.1, 7.2, 1],
  ['Caqui', 71, 19.3, 0.4, 0.1],
  ['Cará cozido', 78, 18.9, 1.5, 0.1],
  ['Carne moída (acém) cozida', 212, 0, 26.7, 10.9],
  ['Carne moída (acém) crua', 137, 0, 19.4, 5.9],
  ['Carne-seca cozida', 313, 0, 26.9, 21.9],
  ['Carne-seca crua', 313, 0, 19.7, 25.4],
  ['Castanha-de-caju torrada salgada', 570, 29.1, 18.5, 46.3],
  ['Castanha-do-pará', 643, 15.1, 14.5, 63.5],
  ['Cebola crua', 39, 8.9, 1.7, 0.1],
  ['Cebolinha crua', 20, 3.4, 1.9, 0.4],
  ['Cenoura cozida', 30, 6.7, 0.8, 0.2],
  ['Cenoura crua', 34, 7.7, 1.3, 0.2],
  ['Cereal matinal de milho', 365, 83.8, 7.2, 1],
  ['Cerveja pilsen', 41, 3.3, 0.6, 0],
  ['Chocolate ao leite', 540, 59.6, 7.2, 30.3],
  ['Chocolate meio amargo', 475, 62.4, 4.9, 29.9],
  ['Chuchu cozido', 19, 4.8, 0.4, 0],
  ['Chuchu cru', 17, 4.1, 0.7, 0.1],
  ['Clara de ovo cozida', 59, 0, 13.4, 0.1],
  ['Coco cru', 406, 10.4, 3.7, 42],
  ['Contrafilé com gordura grelhado', 278, 0, 32.4, 15.5],
  ['Contrafilé sem gordura cru', 157, 0, 24, 6],
  ['Contrafilé sem gordura grelhado', 194, 0, 35.9, 4.5],
  ['Coração de frango grelhado', 207, 0.6, 22.4, 12.1],
  ['Costela bovina assada', 373, 0, 28.8, 27.7],
  ['Costela bovina crua', 358, 0, 16.7, 31.8],
  ['Costela de porco assada', 402, 0, 30.2, 30.3],
  ['Costela de porco crua', 256, 0, 18, 19.8],
  ['Couve crua', 27, 4.3, 2.9, 0.5],
  ['Couve refogada', 90, 8.7, 1.7, 6.6],
  ['Couve-flor cozida', 19, 3.9, 1.2, 0.3],
  ['Couve-flor crua', 23, 4.5, 1.9, 0.2],
  ['Coxa de frango com pele assada', 215, 0.1, 28.5, 10.4],
  ['Coxa de frango sem pele cozida', 167, 0, 26.9, 5.8],
  ['Coxa de frango sem pele crua', 120, 0, 17.8, 4.9],
  ['Coxão mole cozido', 219, 0, 32.4, 8.9],
  ['Coxão mole cru', 169, 0, 21.2, 8.7],
  ['Coxinha de frango frita', 283, 34.5, 9.6, 11.8],
  ['Creme de leite', 221, 4.5, 1.5, 22.5],
  ['Cupim assado', 330, 0, 28.6, 23],
  ['Cuscuz de milho cozido', 113, 25.3, 2.2, 0.7],
  ['Doce de leite', 306, 59.5, 5.5, 6],
  ['Empada de frango assada', 358, 47.5, 6.9, 15.6],
  ['Ervilha em lata', 74, 13.4, 4.6, 0.4],
  ['Espinafre cru', 16, 2.6, 2, 0.2],
  ['Espinafre refogado', 67, 4.2, 2.7, 5.4],
  ['Estrogonofe de carne', 173, 3, 15, 10.8],
  ['Estrogonofe de frango', 157, 2.6, 17.6, 8],
  ['Extrato de tomate', 61, 15, 2.4, 0.2],
  ['Farinha de mandioca torrada', 365, 89.2, 1.2, 0.3],
  ['Farinha de rosca', 371, 75.8, 11.4, 1.5],
  ['Farinha de trigo', 360, 75.1, 9.8, 1.4],
  ['Farofa temperada', 406, 80.3, 2.1, 9.1],
  ['Fécula de mandioca', 331, 81.1, 0.5, 0.3],
  ['Feijão tropeiro', 152, 19.6, 10.2, 6.8],
  ['Feijão-carioca cozido', 76, 13.6, 4.8, 0.5],
  ['Feijão-carioca cru', 329, 61.2, 20, 1.3],
  ['Feijão-fradinho cozido', 78, 13.5, 5.1, 0.6],
  ['Feijão-fradinho cru', 339, 61.2, 20.2, 2.4],
  ['Feijão-preto cozido', 77, 14, 4.5, 0.5],
  ['Feijão-preto cru', 324, 58.8, 21.3, 1.2],
  ['Feijoada', 117, 11.6, 8.7, 6.5],
  ['Fígado bovino grelhado', 225, 4.2, 29.9, 9],
  ['Filé de pescada cru', 107, 0, 16.7, 4],
  ['Filé-mignon cru', 143, 0, 21.6, 5.6],
  ['Filé-mignon grelhado', 220, 0, 32.8, 8.8],
  ['Fraldinha cozida', 338, 0, 24.2, 26],
  ['Frango à milanesa', 221, 7.5, 28.5, 7.8],
  ['Fubá (cru)', 353, 78.9, 7.2, 1.9],
  ['Gema de ovo cozida', 353, 1.6, 15.9, 30.8],
  ['Gergelim', 584, 21.6, 21.2, 50.4],
  ['Goiaba vermelha', 54, 13, 1.1, 0.4],
  ['Goiabada em pasta', 269, 74.1, 0.6, 0],
  ['Grão-de-bico cru', 355, 57.9, 21.2, 5.4],
  ['Hambúrguer bovino grelhado', 210, 11.3, 13.2, 12.4],
  ['Inhame cru', 97, 23.2, 2.1, 0.2],
  ['Iogurte de morango', 70, 9.7, 2.7, 2.3],
  ['Iogurte natural', 51, 1.9, 4.1, 3],
  ['Iogurte natural desnatado', 41, 5.8, 3.8, 0.3],
  ['Kiwi', 51, 11.5, 1.3, 0.6],
  ['Lagarto cozido', 222, 0, 32.9, 9.1],
  ['Lagarto cru', 135, 0, 20.5, 5.2],
  ['Laranja-pera', 37, 8.9, 1, 0.1],
  ['Leite achocolatado', 83, 14.2, 2.1, 2.2],
  ['Leite condensado', 313, 57, 7.7, 6.7],
  ['Leite de coco', 166, 2.2, 1, 18.4],
  ['Leite em pó integral', 497, 39.2, 25.4, 26.9],
  ['Lentilha cozida', 93, 16.3, 6.3, 0.5],
  ['Lentilha crua', 339, 62, 23.2, 0.8],
  ['Limão tahiti', 32, 11.1, 0.9, 0.1],
  ['Linguiça de frango crua', 218, 0, 14.2, 17.4],
  ['Linguiça de frango grelhada', 244, 0, 18.2, 18.4],
  ['Linguiça de porco crua', 227, 0, 16.1, 17.6],
  ['Linguiça de porco grelhada', 296, 0, 23.2, 21.9],
  ['Linhaça', 495, 43.3, 14.1, 32.3],
  ['Lombo de porco assado', 210, 0, 35.7, 6.4],
  ['Lombo de porco cru', 176, 0, 22.6, 8.8],
  ['Maçã Fuji', 56, 15.2, 0.3, 0],
  ['Macarrão (cru)', 371, 77.9, 10, 1.3],
  ['Macarrão à bolonhesa', 120, 22.5, 4.9, 0.9],
  ['Macarrão com ovos (cru)', 371, 76.6, 10.3, 2],
  ['Macarrão instantâneo (cru)', 436, 62.4, 8.8, 17.2],
  ['Maionese', 302, 7.9, 0.6, 30.5],
  ['Maionese de legumes', 96, 8.9, 1.1, 7],
  ['Mamão formosa', 45, 11.6, 0.8, 0.1],
  ['Mamão papaia', 40, 10.4, 0.5, 0.1],
  ['Maminha grelhada', 153, 0, 30.7, 2.4],
  ['Mandioca cozida', 125, 30.1, 0.6, 0.3],
  ['Mandioca crua', 151, 36.2, 1.1, 0.3],
  ['Mandioca frita', 300, 50.3, 1.4, 11.2],
  ['Mandioquinha (batata-baroa) cozida', 80, 18.9, 0.9, 0.2],
  ['Mandioquinha (batata-baroa) crua', 101, 24, 1, 0.2],
  ['Manga Palmer', 72, 19.4, 0.4, 0.2],
  ['Manga Tommy', 51, 12.8, 0.9, 0.2],
  ['Manteiga com sal', 726, 0.1, 0.4, 82.4],
  ['Manteiga sem sal', 758, 0, 0.4, 86],
  ['Maracujá', 68, 12.3, 2, 2.1],
  ['Margarina com sal', 594, 0, 0, 67.2],
  ['Massa de lasanha cozida', 164, 32.5, 5.8, 1.2],
  ['Mel', 309, 84, 0, 0],
  ['Melancia', 33, 8.1, 0.9, 0],
  ['Melão', 29, 7.5, 0.7, 0],
  ['Merluza assada', 122, 0, 26.6, 0.9],
  ['Merluza crua', 89, 0, 16.6, 2],
  ['Milho verde cru', 138, 28.6, 6.6, 0.6],
  ['Milho verde em lata', 98, 17.1, 3.2, 2.4],
  ['Molho de tomate industrializado', 38, 7.7, 1.4, 0.9],
  ['Molho shoyu', 61, 11.6, 3.3, 0.3],
  ['Morango', 30, 6.8, 0.9, 0.3],
  ['Mortadela', 269, 5.8, 12, 21.6],
  ['Músculo cozido', 194, 0, 31.2, 6.7],
  ['Músculo cru', 142, 0, 21.6, 5.5],
  ['Nhoque de batata cozido', 181, 36.8, 5.9, 1.9],
  ['Noz', 620, 18.4, 14, 59.4],
  ['Óleo de canola', 884, 0, 0, 100],
  ['Óleo de girassol', 884, 0, 0, 100],
  ['Óleo de soja', 884, 0, 0, 100],
  ['Omelete de queijo', 268, 0.4, 15.6, 22],
  ['Ovo cozido', 146, 0.6, 13.3, 9.5],
  ['Ovo cru', 143, 1.6, 13, 8.9],
  ['Ovo frito', 240, 1.2, 15.6, 18.6],
  ['Paçoca', 487, 52.4, 16, 26.1],
  ['Paleta cozida', 194, 0, 29.7, 7.4],
  ['Paleta crua', 141, 0, 21, 5.7],
  ['Palmito pupunha em conserva', 29, 5.5, 2.5, 0.5],
  ['Pão de forma integral', 253, 49.9, 9.4, 3.7],
  ['Pão de queijo assado', 363, 34.2, 5.1, 24.6],
  ['Pão francês', 300, 58.6, 8, 3.1],
  ['Pastel de carne frito', 388, 43.8, 10.1, 20.1],
  ['Pastel de queijo frito', 422, 48.1, 8.7, 22.7],
  ['Patinho cru', 133, 0, 21.7, 4.5],
  ['Patinho grelhado', 219, 0, 35.9, 7.3],
  ['Peito de frango com pele assado', 212, 0, 33.4, 7.6],
  ['Peito de frango cozido', 163, 0, 31.5, 3.2],
  ['Peito de frango cru', 119, 0, 21.5, 3],
  ['Peito de frango grelhado', 159, 0, 32, 2.5],
  ['Pepino cru', 10, 2, 0.9, 0],
  ['Pera Williams', 53, 14, 0.6, 0.1],
  ['Pernil assado', 262, 0, 32.1, 13.9],
  ['Pernil cru', 186, 0, 20.1, 11.1],
  ['Peru assado', 163, 0, 26.2, 5.7],
  ['Pescada branca frita', 223, 0, 27.4, 11.8],
  ['Pêssego', 36, 9.3, 0.8, 0],
  ['Picanha com gordura grelhada', 289, 0, 26.4, 19.5],
  ['Picanha sem gordura grelhada', 238, 0, 31.9, 11.3],
  ['Pimentão verde cru', 21, 4.9, 1.1, 0.2],
  ['Pimentão vermelho cru', 23, 5.5, 1, 0.1],
  ['Pipoca com óleo, sem sal', 448, 70.3, 9.9, 15.9],
  ['Polvilho doce', 351, 86.8, 0.4, 0],
  ['Presunto sem capa de gordura', 94, 2.1, 14.3, 2.7],
  ['Purê de tomate', 28, 6.9, 1.4, 0],
  ['Queijo minas frescal', 264, 3.2, 17.4, 20.2],
  ['Queijo mussarela', 330, 3, 22.6, 25.2],
  ['Queijo parmesão', 453, 1.7, 35.6, 33.5],
  ['Queijo prato', 360, 1.9, 22.7, 29.1],
  ['Quiabo cru', 30, 6.4, 1.9, 0.3],
  ['Quibe assado', 136, 12.9, 14.6, 2.7],
  ['Quibe frito', 254, 12.3, 14.9, 15.8],
  ['Rapadura', 352, 90.8, 1, 0.1],
  ['Refrigerante de cola', 34, 8.7, 0, 0],
  ['Refrigerante de guaraná', 39, 10, 0, 0],
  ['Repolho cru', 17, 3.9, 0.9, 0.1],
  ['Requeijão cremoso', 257, 2.4, 9.6, 23.4],
  ['Ricota', 140, 3.8, 12.6, 8.1],
  ['Rúcula crua', 13, 2.2, 1.8, 0.1],
  ['Salame', 398, 2.9, 25.8, 30.6],
  ['Salmão sem pele cru', 170, 0, 19.3, 9.7],
  ['Salmão sem pele grelhado', 243, 0, 26.1, 14.5],
  ['Salsa crua', 33, 5.7, 3.3, 0.6],
  ['Sardinha em óleo', 285, 0, 15.9, 24],
  ['Sardinha frita', 257, 0, 33.4, 12.7],
  ['Sobrecoxa de frango com pele assada', 260, 0, 28.7, 15.2],
  ['Sobrecoxa de frango sem pele assada', 233, 0, 29.2, 12],
  ['Sobrecoxa de frango sem pele crua', 162, 0, 17.6, 9.6],
  ['Suco de laranja-pera', 33, 7.6, 0.7, 0.1],
  ['Tangerina ponkan', 38, 9.6, 0.8, 0.1],
  ['Tapioca com manteiga', 348, 63.6, 0.1, 10.9],
  ['Tofu', 64, 2.1, 6.6, 4],
  ['Tomate cru', 15, 3.1, 1.1, 0.2],
  ['Torrada de pão francês', 377, 74.6, 10.5, 3.3],
  ['Torresmo (toucinho frito)', 697, 0, 27.3, 64.3],
  ['Uva Itália', 53, 13.6, 0.7, 0.2],
  ['Uva Rubi', 49, 12.7, 0.6, 0.2],
  ['Vagem crua', 25, 5.3, 1.8, 0.2],
  ['Yakisoba', 113, 18.3, 7.5, 2.6],
]

/** Foods TACO has no values for. USDA FoodData Central, SR Legacy, public domain: 171265, 171269, 169737, 173757 and the number beside each other one. */
const USDA: Row[] = [
  ['Grão-de-bico cozido', 164, 27.4, 8.9, 2.6],
  ['Leite desnatado', 34, 5, 3.4, 0.1],
  ['Leite integral', 61, 4.8, 3.2, 3.3],
  ['Macarrão cozido', 158, 30.9, 5.8, 0.9],
  ['Alho-poró cozido', 31, 7.6, 0.8, 0.2], // 168426
  ['Ameixa seca', 240, 63.9, 2.2, 0.4], // 168162
  ['Amêndoa sem sal', 579, 21.6, 21.2, 49.9], // 170567
  ['Amora', 43, 9.6, 1.4, 0.5], // 173946
  ['Aspargo cozido', 22, 4.1, 2.4, 0.2], // 168390
  ['Atum em água, escorrido', 116, 0, 25.5, 0.8], // 171986
  ['Avelã', 628, 16.7, 15, 60.8], // 170581
  ['Bacalhau fresco assado', 105, 0, 22.8, 0.9], // 171956
  ['Bacon frito', 468, 1.7, 33.9, 35.1], // 168322
  ['Bagel', 275, 53.4, 10.5, 1.6], // 175049
  ['Baguete de fermentação natural', 272, 51.9, 10.8, 2.4], // 172675
  ['Cereja', 63, 16, 1.1, 0.2], // 171719
  ['Cevadinha cozida', 123, 28.2, 2.3, 0.4], // 170285
  ['Chia', 486, 42.1, 16.5, 30.7], // 170554
  ['Cogumelo shiitake cozido', 56, 14.4, 1.6, 0.2], // 168437
  ['Cogumelo-paris cozido', 28, 5.3, 2.2, 0.5], // 169252
  ['Cogumelo-paris cru', 22, 3.3, 3.1, 0.3], // 169251
  ['Cranberry seco adoçado', 308, 82.8, 0.2, 1.1], // 171723
  ['Cream cheese', 350, 5.5, 6.2, 34.4], // 173418
  ['Creme azedo (sour cream)', 198, 4.6, 2.4, 19.4], // 171257
  ['Creme de leite fresco', 340, 2.8, 2.8, 36.1], // 170859
  ['Croissant de manteiga', 406, 45.8, 8.2, 21], // 174987
  ['Cuscuz marroquino cozido', 112, 23.2, 3.8, 0.2], // 169700
  ['Damasco seco', 241, 62.6, 3.4, 0.5], // 173941
  ['Destilado 40% (vodca, gim, rum, uísque)', 231, 0, 0, 0], // 174815
  ['Ervilha fresca cozida', 84, 15.6, 5.4, 0.2], // 170420
  ['Espinafre cozido', 23, 3.8, 3, 0.3], // 168463
  ['Falafel caseiro', 333, 31.8, 13.3, 17.8], // 172455
  ['Figo', 74, 19.2, 0.8, 0.3], // 173021
  ['Framboesa', 52, 11.9, 1.2, 0.7], // 167755
  ['Granola caseira', 489, 53.9, 13.7, 24.3], // 171646
  ['Homus caseiro', 177, 20.1, 4.9, 8.6], // 172454
  ['Iogurte grego natural desnatado', 59, 3.6, 10.2, 0.4], // 170894
  ['Iogurte grego natural integral', 97, 4, 9, 5], // 171304
  ['Lagosta cozida', 89, 0, 19, 0.9], // 174209
  ['Leite de amêndoas sem açúcar', 15, 1.3, 0.4, 1], // 174832
  ['Macadâmia', 718, 13.8, 7.9, 75.8], // 170178
  ['Macarrão fresco com ovos cozido', 130, 23.5, 5.3, 1.7], // 168901
  ['Macarrão soba cozido', 99, 21.4, 5.1, 0.1], // 168907
  ['Manteiga ghee', 900, 0, 0, 100], // 171314
  ['Mexilhão cozido', 172, 7.4, 23.8, 4.5], // 174217
  ['Milho verde cozido', 96, 21, 3.4, 1.5], // 169999
  ['Mirtilo', 57, 14.5, 0.7, 0.3], // 171711
  ['Molho barbecue', 172, 40.8, 0.8, 0.6], // 174523
  ['Molho pesto', 418, 10.1, 9.8, 37.6], // 171579
  ['Molho sriracha', 93, 19.2, 1.9, 0.9], // 171186
  ['Molho teriyaki', 89, 15.6, 5.9, 0], // 171167
  ['Mostarda', 60, 5.8, 3.7, 3.3], // 172234
  ['Noz-pecã', 691, 13.9, 9.2, 72], // 170182
  ['Ovo mexido', 149, 1.6, 10, 11], // 172187
  ['Pão 100% integral', 252, 42.7, 12.4, 3.5], // 172688
  ['Pão de centeio', 259, 48.3, 8.5, 3.3], // 172684
  ['Pão de fermentação natural', 272, 51.9, 10.8, 2.4], // 172675
  ['Pão de forma branco', 266, 49.4, 8.9, 3.3], // 174924
  ['Pão de hambúrguer ou hot dog', 279, 50.1, 9.8, 3.9], // 172796
  ['Pão italiano', 259, 48.1, 9.5, 2.7], // 174913
  ['Pão multigrãos', 265, 43.3, 13.4, 4.2], // 168013
  ['Pão naan', 291, 50.4, 9.6, 5.7], // 171845
  ['Pão sírio', 275, 55.7, 9.1, 1.2], // 174915
  ['Pasta de amêndoa sem sal', 614, 18.8, 21, 55.5], // 168588
  ['Pasta de amendoim sem sal', 598, 22.3, 22.2, 51.4], // 172470
  ['Peru moído cozido', 203, 0, 27.4, 10.4], // 171506
  ['Pistache sem sal', 560, 27.2, 20.2, 45.3], // 170184
  ['Pizza de pepperoni', 282, 32, 11.7, 11.9], // 173295
  ['Pizza de queijo', 266, 33.3, 11.4, 9.7], // 173292
  ['Polvo cozido', 164, 4.4, 29.8, 2.1], // 174249
  ['Queijo brie', 334, 0.5, 20.8, 27.7], // 172177
  ['Queijo camembert', 300, 0.5, 19.8, 24.3], // 172178
  ['Queijo cottage', 98, 3.4, 11.1, 4.3], // 172179
  ['Queijo de cabra cremoso', 264, 0, 18.5, 21.1], // 173435
  ['Queijo feta', 265, 3.9, 14.2, 21.5], // 173420
  ['Queijo gorgonzola (azul)', 353, 2.3, 21.4, 28.7], // 172175
  ['Queijo gouda', 356, 2.2, 24.9, 27.4], // 171241
  ['Queijo gruyère', 413, 0.4, 29.8, 32.3], // 171242
  ['Queijo provolone', 351, 2.1, 25.6, 26.6], // 170850
  ['Queijo suíço', 393, 1.4, 27, 31], // 171251
  ['Quinoa cozida', 120, 21.3, 4.4, 1.9], // 168917
  ['Romã', 83, 18.7, 1.7, 1.2], // 169134
  ['Semente de abóbora sem casca', 559, 10.7, 30.2, 49], // 170556
  ['Semente de girassol sem casca', 584, 20, 20.8, 51.5], // 170562
  ['Sorvete de chocolate', 216, 28.2, 3.8, 11], // 168809
  ['Sorvete de creme', 207, 23.6, 3.5, 11], // 167575
  ['Tempeh', 192, 7.6, 20.3, 10.8], // 174272
  ['Tilápia assada', 128, 0, 26.2, 2.7], // 175177
  ['Tilápia crua', 96, 0, 20.1, 1.7], // 175176
  ['Tortilha de milho', 218, 44.6, 5.7, 2.9], // 175036
  ['Tortilha de trigo', 306, 49.4, 8.2, 8], // 175037
  ['Truta assada', 168, 0, 23.8, 7.4], // 173718
  ['Vagem cozida', 35, 7.9, 1.9, 0.3], // 169141
  ['Vinho branco', 82, 2.6, 0.1, 0], // 174837
  ['Vinho tinto', 85, 2.6, 0.1, 0], // 173190
  ['Whey protein em pó', 352, 6.3, 78.1, 1.6], // 173180
]

/** No energy, so nothing to look up. For bread and other recipes. */
const PLAIN: Row[] = [
  ['Água', 0, 0, 0, 0],
  ['Sal', 0, 0, 0, 0],
]

/** Suggested before the others. Names must be in the lists above. */
export const EVERYDAY = new Set([
  'Arroz branco cozido', 'Feijão-carioca cozido', 'Feijão-preto cozido', 'Macarrão cozido', 'Pão francês', 'Pão de forma integral', 'Pão de fermentação natural',
  'Peito de frango grelhado', 'Peito de frango cozido', 'Sobrecoxa de frango sem pele assada', 'Carne moída (acém) cozida', 'Patinho grelhado',
  'Alcatra grelhada', 'Ovo cozido', 'Ovo frito', 'Leite integral', 'Leite desnatado', 'Iogurte natural', 'Queijo mussarela', 'Queijo minas frescal',
  'Banana-prata', 'Maçã Fuji', 'Mamão papaia', 'Laranja-pera', 'Batata cozida', 'Batata-doce cozida', 'Mandioca cozida', 'Tomate cru', 'Alface crespa',
  'Cenoura crua', 'Azeite de oliva', 'Óleo de soja', 'Manteiga com sal', 'Aveia em flocos',
])

export const FOODS = [...TACO, ...USDA, ...PLAIN].map(([name, kcalPer100g, carbs, protein, fat]) => ({
  name,
  kcalPer100g,
  macrosPer100g: { carbs, protein, fat },
}))
