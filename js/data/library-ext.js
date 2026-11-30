/* tools/build_library.js tarafından üretildi — elle düzenlemeyin; tools/library_src/ içindeki listeleri değiştirin. */
(function (root) {
  'use strict';
  const EXT = [
 {
  "id": "organik",
  "title": "Organik Kimya",
  "groups": [
   {
    "title": "Alkanlar ve sikloalkanlar",
    "items": [
     [
      "N-heptan",
      "cid:8900"
     ],
     [
      "Nonan",
      "cid:8141"
     ],
     [
      "Dekan",
      "cid:15600"
     ],
     [
      "Dodekan",
      "cid:8182"
     ],
     [
      "Hekzadekan",
      "cid:11006",
      "Setan"
     ],
     [
      "İzobütan",
      "cid:6360"
     ],
     [
      "İzopentan",
      "cid:6556"
     ],
     [
      "Neopentan",
      "cid:10041"
     ],
     [
      "İzooktan (2,2,4-trimetilpentan)",
      "cid:10907",
      "Oktan sayısı 100"
     ],
     [
      "2-Metilpentan",
      "cid:7892"
     ],
     [
      "2,3-Dimetilbütan",
      "cid:6589"
     ],
     [
      "Siklopropan",
      "cid:6351"
     ],
     [
      "Siklobütan",
      "cid:9250"
     ],
     [
      "Siklopentan",
      "cid:9253"
     ],
     [
      "Sikloheptan",
      "cid:9265"
     ],
     [
      "Siklooktan",
      "cid:9266"
     ],
     [
      "Metilsiklohekzan",
      "cid:7962"
     ],
     [
      "Dekalin",
      "cid:7044"
     ],
     [
      "Norbornan",
      "cid:9233"
     ],
     [
      "Skualan",
      "cid:8089"
     ]
    ]
   },
   {
    "title": "Alkenler, alkinler ve dienler",
    "items": [
     [
      "Propen (Propilen)",
      "cid:8252"
     ],
     [
      "1-Büten",
      "cid:7844"
     ],
     [
      "İzobüten",
      "cid:8255"
     ],
     [
      "1-Penten",
      "cid:8004"
     ],
     [
      "1-Hekzen",
      "cid:11597"
     ],
     [
      "Siklopenten",
      "cid:8882"
     ],
     [
      "Siklohekzen",
      "cid:8079"
     ],
     [
      "1,3-Bütadien",
      "cid:7845"
     ],
     [
      "İzopren",
      "cid:6557",
      "Kauçuk monomeri"
     ],
     [
      "1,3-Siklohekzadien",
      "cid:11605"
     ],
     [
      "Siklooktatetraen",
      "cid:637866",
      "Aromatik olmayan"
     ],
     [
      "Allen (Propadien)",
      "cid:10037"
     ],
     [
      "Propin",
      "cid:6335"
     ],
     [
      "1-Bütin",
      "cid:7846"
     ],
     [
      "2-Bütin",
      "cid:10419"
     ],
     [
      "Fenilasetilen",
      "cid:10821"
     ],
     [
      "trans-Stilben",
      "cid:638088"
     ],
     [
      "cis-Stilben",
      "cid:5356785"
     ],
     [
      "Norbornen",
      "cid:638051"
     ],
     [
      "1,5-Siklooktadien",
      "cid:82916"
     ],
     [
      "Vinil klorür",
      "cid:6338",
      "PVC monomeri"
     ],
     [
      "Tetrafloroetilen",
      "cid:8301",
      "Teflon monomeri"
     ],
     [
      "Akrilonitril",
      "cid:7855"
     ]
    ]
   },
   {
    "title": "Aromatik hidrokarbonlar",
    "items": [
     [
      "o-Ksilen",
      "cid:7237"
     ],
     [
      "m-Ksilen",
      "cid:7929"
     ],
     [
      "p-Ksilen",
      "cid:7809"
     ],
     [
      "Etilbenzen",
      "cid:7500"
     ],
     [
      "Kümen",
      "cid:7406"
     ],
     [
      "Mezitilen",
      "cid:7947"
     ],
     [
      "Duren",
      "cid:7269"
     ],
     [
      "Bifenil",
      "cid:7095"
     ],
     [
      "Difenilmetan",
      "cid:7580"
     ],
     [
      "Trifenilmetan",
      "cid:10614"
     ],
     [
      "İnden",
      "cid:7219"
     ],
     [
      "İndan",
      "cid:10326"
     ],
     [
      "Floren",
      "cid:6853"
     ],
     [
      "Azulen",
      "cid:9231",
      "Mavi hidrokarbon"
     ],
     [
      "Asenaften",
      "cid:6734"
     ],
     [
      "Antrasen",
      "cid:8418"
     ],
     [
      "Fenantren",
      "cid:995"
     ],
     [
      "Piren",
      "cid:31423"
     ],
     [
      "Krizen",
      "cid:9171"
     ],
     [
      "Tetrasen",
      "cid:7080"
     ],
     [
      "Pentasen",
      "cid:8671"
     ],
     [
      "Trifenilen",
      "cid:9170"
     ],
     [
      "Koronen",
      "cid:9115"
     ],
     [
      "Benzo[a]piren",
      "cid:2336",
      "Kanserojen"
     ],
     [
      "Tetralin",
      "cid:8404"
     ],
     [
      "Hekzametilbenzen",
      "cid:6908"
     ],
     [
      "p-Simen",
      "cid:7463"
     ]
    ]
   },
   {
    "title": "Halojenli bileşikler",
    "items": [
     [
      "Klorometan",
      "cid:6327"
     ],
     [
      "Diklorometan",
      "cid:6344"
     ],
     [
      "Karbon tetraklorür",
      "cid:5943"
     ],
     [
      "Bromometan",
      "cid:6323"
     ],
     [
      "İyodometan",
      "cid:6328"
     ],
     [
      "Kloroetan",
      "cid:6337"
     ],
     [
      "Bromoetan",
      "cid:6332"
     ],
     [
      "1,2-Dikloroetan",
      "cid:11"
     ],
     [
      "Klorobenzen",
      "cid:7964"
     ],
     [
      "Bromobenzen",
      "cid:7961"
     ],
     [
      "İyodobenzen",
      "cid:11575"
     ],
     [
      "Florobenzen",
      "cid:10008"
     ],
     [
      "Benzil klorür",
      "cid:7503"
     ],
     [
      "1-Bromobütan",
      "cid:8002"
     ],
     [
      "2-Bromobütan",
      "cid:6554"
     ],
     [
      "tert-Bütil klorür",
      "cid:10486"
     ],
     [
      "Trikloroetilen",
      "cid:6575"
     ],
     [
      "Tetrakloroetilen",
      "cid:31373"
     ],
     [
      "Hekzaklorobenzen",
      "cid:8370"
     ],
     [
      "DDT",
      "cid:3036",
      "Pestisit"
     ],
     [
      "Diklorodiflorometan (Freon-12)",
      "cid:6391"
     ],
     [
      "Bromoform",
      "cid:5558"
     ],
     [
      "İyodoform",
      "cid:6374"
     ],
     [
      "Allil bromür",
      "cid:7841"
     ],
     [
      "Kloral hidrat",
      "cid:2707"
     ]
    ]
   },
   {
    "title": "Alkoller ve fenoller",
    "items": [
     [
      "2-Bütanol",
      "cid:6568"
     ],
     [
      "tert-Bütanol",
      "cid:6386"
     ],
     [
      "İzobütanol",
      "cid:6560"
     ],
     [
      "1-Pentanol",
      "cid:6276"
     ],
     [
      "1-Hekzanol",
      "cid:8103"
     ],
     [
      "1-Oktanol",
      "cid:957"
     ],
     [
      "Siklohekzanol",
      "cid:7966"
     ],
     [
      "Benzil alkol",
      "cid:244"
     ],
     [
      "Allil alkol",
      "cid:7858"
     ],
     [
      "Propargil alkol",
      "cid:7859"
     ],
     [
      "2-Feniletanol",
      "cid:6054",
      "Gül kokusu"
     ],
     [
      "Propilen glikol",
      "cid:1030"
     ],
     [
      "1,3-Propandiol",
      "cid:10442"
     ],
     [
      "1,4-Bütandiol",
      "cid:8064"
     ],
     [
      "Sorbitol",
      "cid:5780"
     ],
     [
      "Mannitol",
      "cid:6251"
     ],
     [
      "Ksilitol",
      "cid:6912"
     ],
     [
      "Eritritol",
      "cid:222285"
     ],
     [
      "miyo-İnositol",
      "cid:892"
     ],
     [
      "Katekol",
      "cid:289"
     ],
     [
      "Rezorsinol",
      "cid:5054"
     ],
     [
      "Hidrokinon",
      "cid:785"
     ],
     [
      "Pirogalol",
      "cid:1057"
     ],
     [
      "Floroglusinol",
      "cid:359"
     ],
     [
      "o-Krezol",
      "cid:335"
     ],
     [
      "m-Krezol",
      "cid:342"
     ],
     [
      "p-Krezol",
      "cid:2879"
     ],
     [
      "Timol",
      "cid:6989",
      "Kekik"
     ],
     [
      "Karvakrol",
      "cid:10364",
      "Kekik"
     ],
     [
      "Öjenol",
      "cid:3314",
      "Karanfil"
     ],
     [
      "Gayakol",
      "cid:460"
     ],
     [
      "2-Naftol",
      "cid:8663"
     ],
     [
      "1-Naftol",
      "cid:7005"
     ],
     [
      "Bisfenol A",
      "cid:6623"
     ]
    ]
   },
   {
    "title": "Eterler ve epoksitler",
    "items": [
     [
      "Anisol",
      "cid:7519"
     ],
     [
      "Dimetil eter",
      "cid:8254"
     ],
     [
      "Metil tert-bütil eter (MTBE)",
      "cid:15413"
     ],
     [
      "Tetrahidrofuran (THF)",
      "cid:8028"
     ],
     [
      "1,4-Dioksan",
      "cid:31275"
     ],
     [
      "Etilen oksit",
      "cid:6354"
     ],
     [
      "Propilen oksit",
      "cid:6378"
     ],
     [
      "Difenil eter",
      "cid:7583"
     ],
     [
      "18-Taç-6",
      "cid:28557",
      "Taç eter"
     ],
     [
      "1,2-Dimetoksietan",
      "cid:8071"
     ],
     [
      "Tetrahidropiran",
      "cid:8894"
     ],
     [
      "Oksetan",
      "cid:10423"
     ],
     [
      "Epiklorohidrin",
      "cid:7835"
     ]
    ]
   },
   {
    "title": "Aldehitler ve ketonlar",
    "items": [
     [
      "Propanal",
      "cid:527"
     ],
     [
      "Bütanal",
      "cid:261"
     ],
     [
      "İzobütiraldehit",
      "cid:6561"
     ],
     [
      "Pentanal",
      "cid:8063"
     ],
     [
      "Hekzanal",
      "cid:6184"
     ],
     [
      "Akrolein",
      "cid:7847"
     ],
     [
      "Krotonaldehit",
      "cid:447466"
     ],
     [
      "Benzaldehit",
      "cid:240",
      "Badem kokusu"
     ],
     [
      "Sinnamaldehit",
      "cid:637511",
      "Tarçın"
     ],
     [
      "Vanilin",
      "cid:1183"
     ],
     [
      "Salisilaldehit",
      "cid:6998"
     ],
     [
      "p-Anisaldehit",
      "cid:31244"
     ],
     [
      "Furfural",
      "cid:7362"
     ],
     [
      "Glioksal",
      "cid:7860"
     ],
     [
      "Glutaraldehit",
      "cid:3485"
     ],
     [
      "Sitral",
      "cid:638011",
      "Limon otu"
     ],
     [
      "Sitronellal",
      "cid:7794"
     ],
     [
      "2-Bütanon (MEK)",
      "cid:6569"
     ],
     [
      "2-Pentanon",
      "cid:7895"
     ],
     [
      "3-Pentanon",
      "cid:7288"
     ],
     [
      "Siklopentanon",
      "cid:8452"
     ],
     [
      "Siklohekzanon",
      "cid:7967"
     ],
     [
      "Asetofenon",
      "cid:7410"
     ],
     [
      "Benzofenon",
      "cid:3102"
     ],
     [
      "Benzil",
      "cid:8651"
     ],
     [
      "Diasetil",
      "cid:650",
      "Tereyağı aroması"
     ],
     [
      "Asetilaseton",
      "cid:31261"
     ],
     [
      "Mezitil oksit",
      "cid:8858"
     ],
     [
      "Metil vinil keton",
      "cid:6570"
     ],
     [
      "Kâfur",
      "cid:2537"
     ],
     [
      "Menton",
      "cid:26447"
     ],
     [
      "β-İyonon",
      "cid:638014",
      "Menekşe kokusu"
     ],
     [
      "Muskon",
      "cid:7160826",
      "Misk"
     ],
     [
      "1,4-Benzokinon",
      "cid:4650"
     ],
     [
      "1,4-Naftokinon",
      "cid:8530"
     ],
     [
      "Antrakinon",
      "cid:6780"
     ],
     [
      "9-Florenon",
      "cid:10241"
     ],
     [
      "2-Heptanon",
      "cid:8051"
     ],
     [
      "İzoforon",
      "cid:6544"
     ]
    ]
   },
   {
    "title": "Karboksilik asitler",
    "items": [
     [
      "Propiyonik asit",
      "cid:1032"
     ],
     [
      "Bütirik asit",
      "cid:264",
      "Tereyağı"
     ],
     [
      "İzobütirik asit",
      "cid:6590"
     ],
     [
      "Valerik asit",
      "cid:7991"
     ],
     [
      "Hekzanoik asit (Kaproik asit)",
      "cid:8892"
     ],
     [
      "Oktanoik asit (Kaprilik asit)",
      "cid:379"
     ],
     [
      "Dekanoik asit (Kaprik asit)",
      "cid:2969"
     ],
     [
      "Laurik asit",
      "cid:3893"
     ],
     [
      "Miristik asit",
      "cid:11005"
     ],
     [
      "Akrilik asit",
      "cid:6581"
     ],
     [
      "Metakrilik asit",
      "cid:4093"
     ],
     [
      "Krotonik asit",
      "cid:637090"
     ],
     [
      "Sorbik asit",
      "cid:643460",
      "Koruyucu"
     ],
     [
      "Malonik asit",
      "cid:867"
     ],
     [
      "Glutarik asit",
      "cid:743"
     ],
     [
      "Adipik asit",
      "cid:196",
      "Naylon monomeri"
     ],
     [
      "Pimelik asit",
      "cid:385"
     ],
     [
      "Suberik asit",
      "cid:10457"
     ],
     [
      "Maleik asit",
      "cid:444266",
      "cis izomer"
     ],
     [
      "L-Tartarik asit",
      "cid:444305",
      "Şarap taşı"
     ],
     [
      "L-Malik asit",
      "cid:222656",
      "Elma asidi"
     ],
     [
      "Glikolik asit",
      "cid:757"
     ],
     [
      "Glioksilik asit",
      "cid:760"
     ],
     [
      "Levulinik asit",
      "cid:11579"
     ],
     [
      "Fenilasetik asit",
      "cid:999"
     ],
     [
      "Sinamik asit",
      "cid:444539"
     ],
     [
      "Ftalik asit",
      "cid:1017"
     ],
     [
      "Tereftalik asit",
      "cid:7489",
      "PET monomeri"
     ],
     [
      "İzoftalik asit",
      "cid:8496"
     ],
     [
      "Gallik asit",
      "cid:370"
     ],
     [
      "Kloroasetik asit",
      "cid:300"
     ],
     [
      "Trikloroasetik asit",
      "cid:6421"
     ],
     [
      "Trifloroasetik asit",
      "cid:6422"
     ],
     [
      "Mandelik asit",
      "cid:1292"
     ],
     [
      "p-Aminobenzoik asit (PABA)",
      "cid:978"
     ],
     [
      "Pikolinik asit",
      "cid:1018"
     ],
     [
      "Mevalonik asit",
      "cid:449"
     ],
     [
      "Ferulik asit",
      "cid:445858"
     ],
     [
      "Kafeik asit",
      "cid:689043"
     ],
     [
      "p-Kumarik asit",
      "cid:637542"
     ],
     [
      "Sinapik asit",
      "cid:10743"
     ],
     [
      "Şikimik asit",
      "cid:8742"
     ],
     [
      "Kinik asit",
      "cid:6508"
     ],
     [
      "Klorojenik asit",
      "cid:1794427",
      "Kahve"
     ]
    ]
   },
   {
    "title": "Esterler, laktonlar ve anhidritler",
    "items": [
     [
      "Metil asetat",
      "cid:6584"
     ],
     [
      "Propil asetat",
      "cid:7997"
     ],
     [
      "Bütil asetat",
      "cid:31272"
     ],
     [
      "İzoamil asetat",
      "cid:31276",
      "Muz aroması"
     ],
     [
      "Benzil asetat",
      "cid:8785",
      "Yasemin"
     ],
     [
      "Etil format",
      "cid:8025"
     ],
     [
      "Metil format",
      "cid:7865"
     ],
     [
      "Etil bütirat",
      "cid:7762",
      "Ananas aroması"
     ],
     [
      "Metil salisilat",
      "cid:4133",
      "Keklik üzümü yağı"
     ],
     [
      "Etil benzoat",
      "cid:7165"
     ],
     [
      "Metil benzoat",
      "cid:7150"
     ],
     [
      "Dimetil ftalat",
      "cid:8554"
     ],
     [
      "Dibütil ftalat",
      "cid:3026"
     ],
     [
      "Bis(2-etilhekzil) ftalat (DEHP)",
      "cid:8343",
      "Plastikleştirici"
     ],
     [
      "Etil laktat",
      "cid:7344"
     ],
     [
      "γ-Bütirolakton",
      "cid:7302"
     ],
     [
      "δ-Valerolakton",
      "cid:10953"
     ],
     [
      "ε-Kaprolakton",
      "cid:10401"
     ],
     [
      "Kumarin",
      "cid:323"
     ],
     [
      "Asetik anhidrit",
      "cid:7918"
     ],
     [
      "Maleik anhidrit",
      "cid:7923"
     ],
     [
      "Ftalik anhidrit",
      "cid:6811"
     ],
     [
      "Süksinik anhidrit",
      "cid:7922"
     ],
     [
      "Dimetil karbonat",
      "cid:12021"
     ],
     [
      "Etilen karbonat",
      "cid:7303"
     ],
     [
      "Triasetin",
      "cid:5541"
     ],
     [
      "Metil metakrilat",
      "cid:6658",
      "Pleksiglas monomeri"
     ],
     [
      "Vinil asetat",
      "cid:7904"
     ],
     [
      "Etil asetoasetat",
      "cid:8868"
     ],
     [
      "Dietil malonat",
      "cid:7761"
     ]
    ]
   },
   {
    "title": "Azotlu bileşikler",
    "items": [
     [
      "Dimetilamin",
      "cid:674"
     ],
     [
      "Trimetilamin",
      "cid:1146",
      "Balık kokusu"
     ],
     [
      "Etilamin",
      "cid:6341"
     ],
     [
      "Dietilamin",
      "cid:8021"
     ],
     [
      "Trietilamin",
      "cid:8471"
     ],
     [
      "Propilamin",
      "cid:7852"
     ],
     [
      "İzopropilamin",
      "cid:6363"
     ],
     [
      "Bütilamin",
      "cid:8007"
     ],
     [
      "tert-Bütilamin",
      "cid:6385"
     ],
     [
      "Etilendiamin",
      "cid:3301"
     ],
     [
      "Putresin",
      "cid:1045"
     ],
     [
      "Kadaverin",
      "cid:273"
     ],
     [
      "Spermidin",
      "cid:1102"
     ],
     [
      "Spermin",
      "cid:1103"
     ],
     [
      "Hekzametilendiamin",
      "cid:16402",
      "Naylon monomeri"
     ],
     [
      "Benzilamin",
      "cid:7504"
     ],
     [
      "Difenilamin",
      "cid:11487"
     ],
     [
      "N,N-Dimetilanilin",
      "cid:949"
     ],
     [
      "p-Toluidin",
      "cid:7813"
     ],
     [
      "p-Fenilendiamin",
      "cid:7814"
     ],
     [
      "Pirolidin",
      "cid:31268"
     ],
     [
      "Piperidin",
      "cid:8082"
     ],
     [
      "Piperazin",
      "cid:4837"
     ],
     [
      "Morfolin",
      "cid:8083"
     ],
     [
      "DABCO",
      "cid:9237"
     ],
     [
      "Kinüklidin",
      "cid:7527"
     ],
     [
      "Hekzametilentetramin",
      "cid:4101"
     ],
     [
      "Formamit",
      "cid:713"
     ],
     [
      "N,N-Dimetilformamit (DMF)",
      "cid:6228"
     ],
     [
      "N,N-Dimetilasetamit",
      "cid:31374"
     ],
     [
      "N-Metil-2-pirolidon (NMP)",
      "cid:13387"
     ],
     [
      "Asetanilit",
      "cid:904"
     ],
     [
      "Benzamit",
      "cid:2331"
     ],
     [
      "Kaprolaktam",
      "cid:7768",
      "Naylon 6 monomeri"
     ],
     [
      "Tiyoüre",
      "cid:2723790"
     ],
     [
      "Guanidin",
      "cid:3520"
     ],
     [
      "Biüret",
      "cid:7913"
     ],
     [
      "Asetonitril",
      "cid:6342"
     ],
     [
      "Propiyonitril",
      "cid:7854"
     ],
     [
      "Benzonitril",
      "cid:7505"
     ],
     [
      "Malononitril",
      "cid:8010"
     ],
     [
      "Nitrometan",
      "cid:6375"
     ],
     [
      "Nitroetan",
      "cid:6587"
     ],
     [
      "Nitrobenzen",
      "cid:7416"
     ],
     [
      "2,4-Dinitrofenol",
      "cid:1493"
     ],
     [
      "Pikrik asit",
      "cid:6954"
     ],
     [
      "Hidroksilamin",
      "cid:787"
     ],
     [
      "Hidrazin",
      "cid:9321"
     ],
     [
      "Fenilhidrazin",
      "cid:7516"
     ],
     [
      "Azobenzen",
      "cid:2272"
     ],
     [
      "Metil izosiyanat",
      "cid:12228"
     ],
     [
      "Fenil izotiyosiyanat",
      "cid:7673"
     ],
     [
      "Allil izotiyosiyanat",
      "cid:5971",
      "Hardal yağı"
     ],
     [
      "Melamin",
      "cid:7955"
     ]
    ]
   },
   {
    "title": "Kükürt ve fosfor bileşikleri",
    "items": [
     [
      "Metantiyol",
      "cid:878"
     ],
     [
      "Etantiyol",
      "cid:6343"
     ],
     [
      "Tiyofenol",
      "cid:7969"
     ],
     [
      "Dimetil sülfür",
      "cid:1068"
     ],
     [
      "Dimetil disülfür",
      "cid:12232"
     ],
     [
      "Dimetil sülfoksit (DMSO)",
      "cid:679"
     ],
     [
      "Sülfolan",
      "cid:31347"
     ],
     [
      "Dialil disülfür",
      "cid:16590",
      "Sarımsak"
     ],
     [
      "Allisin",
      "cid:65036",
      "Sarımsak"
     ],
     [
      "Karbon disülfür",
      "cid:6348"
     ],
     [
      "Metansülfonik asit",
      "cid:6395"
     ],
     [
      "p-Toluensülfonik asit",
      "cid:6101"
     ],
     [
      "Benzensülfonik asit",
      "cid:7371"
     ],
     [
      "Sülfanilik asit",
      "cid:8479"
     ],
     [
      "Trimetil fosfat",
      "cid:10541"
     ],
     [
      "Trifenilfosfin",
      "cid:11776"
     ],
     [
      "Trifenilfosfin oksit",
      "cid:13097"
     ],
     [
      "Tribütil fosfat",
      "cid:31357"
     ]
    ]
   },
   {
    "title": "Heterohalkalı bileşikler (genişletilmiş)",
    "items": [
     [
      "Pirazol",
      "cid:1048"
     ],
     [
      "Oksazol",
      "cid:9255"
     ],
     [
      "İzoksazol",
      "cid:9254"
     ],
     [
      "Tiyazol",
      "cid:9256"
     ],
     [
      "İzotiyazol",
      "cid:67515"
     ],
     [
      "1,2,4-Triazol",
      "cid:9257"
     ],
     [
      "1,2,3-Triazol",
      "cid:67516"
     ],
     [
      "Tetrazol",
      "cid:67519"
     ],
     [
      "Piridazin",
      "cid:9259"
     ],
     [
      "Pirazin",
      "cid:9261"
     ],
     [
      "1,3,5-Triazin",
      "cid:9262"
     ],
     [
      "Kinolin",
      "cid:7047"
     ],
     [
      "İzokinolin",
      "cid:8405"
     ],
     [
      "Akridin",
      "cid:9215"
     ],
     [
      "Kinoksalin",
      "cid:7045"
     ],
     [
      "Kinazolin",
      "cid:9210"
     ],
     [
      "Sinolin",
      "cid:9208"
     ],
     [
      "Ftalazin",
      "cid:9207"
     ],
     [
      "Pteridin",
      "cid:1043"
     ],
     [
      "Karbazol",
      "cid:6854"
     ],
     [
      "Dibenzofuran",
      "cid:568"
     ],
     [
      "Dibenzotiyofen",
      "cid:3023"
     ],
     [
      "Benzofuran",
      "cid:9223"
     ],
     [
      "Benzotiyofen",
      "cid:7221"
     ],
     [
      "Benzimidazol",
      "cid:5798"
     ],
     [
      "Benzoksazol",
      "cid:9228"
     ],
     [
      "Benzotiyazol",
      "cid:7222"
     ],
     [
      "İndazol",
      "cid:9221"
     ],
     [
      "İndolizin",
      "cid:9230"
     ],
     [
      "Ksantin",
      "cid:1188"
     ],
     [
      "Hipoksantin",
      "cid:135398638"
     ],
     [
      "Ürik asit",
      "cid:1175"
     ],
     [
      "Teobromin",
      "cid:5429",
      "Kakao"
     ],
     [
      "Teofilin",
      "cid:2153",
      "Çay"
     ],
     [
      "Fenotiyazin",
      "cid:7108"
     ],
     [
      "Fenoksazin",
      "cid:67278"
     ],
     [
      "Porfin",
      "cid:66868"
     ],
     [
      "Aziridin",
      "cid:9033"
     ],
     [
      "Azetidin",
      "cid:10422"
     ],
     [
      "2-Metilpiridin (α-Pikolin)",
      "cid:7975"
     ],
     [
      "2,6-Lutidin",
      "cid:7937"
     ],
     [
      "4-Dimetilaminopiridin (DMAP)",
      "cid:14284"
     ],
     [
      "2,2'-Bipiridin",
      "cid:1474"
     ],
     [
      "1,10-Fenantrolin",
      "cid:1318"
     ],
     [
      "Terpiridin",
      "cid:70848"
     ],
     [
      "Hidantoin",
      "cid:10006"
     ],
     [
      "Barbitürik asit",
      "cid:6211"
     ],
     [
      "Alloksan",
      "cid:5781"
     ],
     [
      "İzatin",
      "cid:7054"
     ],
     [
      "Oksindol",
      "cid:321710"
     ],
     [
      "2-Pirolidon",
      "cid:12025"
     ],
     [
      "Süksinimit",
      "cid:11439"
     ],
     [
      "Ftalimit",
      "cid:6809"
     ],
     [
      "Maleimit",
      "cid:10935"
     ],
     [
      "Sakarin",
      "cid:5143",
      "Tatlandırıcı"
     ],
     [
      "Asesülfam",
      "cid:36573",
      "Tatlandırıcı"
     ]
    ]
   },
   {
    "title": "Endüstriyel kimyasallar ve monomerler",
    "items": [
     [
      "Fosgen",
      "cid:6371"
     ],
     [
      "Toluen diizosiyanat (TDI)",
      "cid:11443",
      "Poliüretan"
     ],
     [
      "Metilen difenil diizosiyanat (MDI)",
      "cid:7570",
      "Poliüretan"
     ],
     [
      "Kloropren",
      "cid:31369",
      "Neopren monomeri"
     ],
     [
      "Laktit",
      "cid:7272",
      "PLA monomeri"
     ],
     [
      "Glikolit",
      "cid:65432"
     ],
     [
      "Stiren oksit",
      "cid:7276"
     ],
     [
      "Metil akrilat",
      "cid:7294"
     ],
     [
      "Akrilamit",
      "cid:6579"
     ],
     [
      "Dimetil tereftalat",
      "cid:8441"
     ],
     [
      "Pentaeritritol",
      "cid:8285"
     ],
     [
      "Trimetilolpropan",
      "cid:6510"
     ],
     [
      "Neopentil glikol",
      "cid:31344"
     ]
    ]
   }
  ]
 },
 {
  "id": "biyokimya",
  "title": "Biyokimya",
  "groups": [
   {
    "title": "Amino asit türevleri ve peptitler",
    "items": [
     [
      "L-Ornitin",
      "cid:6262",
      "Üre döngüsü"
     ],
     [
      "L-Sitrülin",
      "cid:9750",
      "Üre döngüsü"
     ],
     [
      "L-Homosistein",
      "cid:91552"
     ],
     [
      "L-Sistin",
      "cid:67678",
      "Disülfür köprüsü"
     ],
     [
      "L-Selenosistein",
      "cid:25076",
      "21. amino asit"
     ],
     [
      "L-Pirolizin",
      "cid:5460671",
      "22. amino asit"
     ],
     [
      "L-DOPA (Levodopa)",
      "cid:6047"
     ],
     [
      "L-Karnitin",
      "cid:10917"
     ],
     [
      "Kreatin",
      "cid:586"
     ],
     [
      "Kreatinin",
      "cid:588"
     ],
     [
      "Fosfokreatin",
      "cid:9548602"
     ],
     [
      "β-Alanin",
      "cid:239"
     ],
     [
      "Sarkozin",
      "cid:1088"
     ],
     [
      "Betain",
      "cid:247"
     ],
     [
      "Glutatyon",
      "cid:124886",
      "Antioksidan tripeptit"
     ],
     [
      "Karnozin",
      "cid:439224",
      "Dipeptit"
     ],
     [
      "Anserin",
      "cid:112072"
     ],
     [
      "Ergotiyonein",
      "cid:5351619"
     ],
     [
      "S-Adenozilmetiyonin (SAM)",
      "cid:34755",
      "Metil vericisi"
     ],
     [
      "S-Adenozilhomosistein",
      "cid:439155"
     ],
     [
      "L-Homoserin",
      "cid:12647"
     ],
     [
      "4-Hidroksiprolin",
      "cid:5810",
      "Kolajen"
     ],
     [
      "L-Kinürenin",
      "cid:161166"
     ],
     [
      "5-Hidroksitriptofan",
      "cid:144"
     ],
     [
      "N-Asetilglutamat",
      "cid:70914"
     ],
     [
      "Piroglutamik asit",
      "cid:7405"
     ],
     [
      "Aspartam",
      "cid:134601",
      "Tatlandırıcı dipeptit"
     ],
     [
      "D-Serin",
      "cid:71077"
     ],
     [
      "D-Aspartik asit",
      "cid:83887"
     ],
     [
      "α-Aminobütirik asit",
      "cid:6657"
     ],
     [
      "Norlösin",
      "cid:21236"
     ],
     [
      "Norvalin",
      "cid:65098"
     ],
     [
      "L-Teanin",
      "cid:439378",
      "Çay"
     ],
     [
      "Kanavanin",
      "cid:439202"
     ],
     [
      "Mimozin",
      "cid:440473"
     ],
     [
      "Glisilglisin",
      "cid:11163",
      "En basit dipeptit"
     ],
     [
      "Alanilalanin",
      "cid:5484352"
     ],
     [
      "N-Asetilsistein",
      "cid:12035"
     ],
     [
      "Taurin",
      "cid:1123"
     ],
     [
      "γ-Glutamilsistein",
      "cid:123938"
     ],
     [
      "3-Metilhistidin",
      "cid:64969"
     ],
     [
      "N-Formilmetiyonin",
      "cid:439750",
      "Bakteride ilk amino asit"
     ]
    ]
   },
   {
    "title": "Karbonhidratlar (genişletilmiş)",
    "items": [
     [
      "D-Gliseraldehit",
      "cid:79014",
      "En basit aldoz"
     ],
     [
      "Dihidroksiaseton",
      "cid:670",
      "En basit ketoz"
     ],
     [
      "D-Eritroz",
      "cid:94176"
     ],
     [
      "D-Treoz",
      "cid:439665"
     ],
     [
      "D-Ksiloz",
      "cid:135191"
     ],
     [
      "L-Arabinoz",
      "cid:439195"
     ],
     [
      "D-Liksoz",
      "cid:439240"
     ],
     [
      "D-Ribuloz",
      "cid:151261"
     ],
     [
      "D-Ksiluloz",
      "cid:5289590"
     ],
     [
      "D-Mannoz",
      "cid:18950"
     ],
     [
      "D-Alloz",
      "cid:439507"
     ],
     [
      "D-Altroz",
      "cid:441032"
     ],
     [
      "D-Guloz",
      "cid:441033"
     ],
     [
      "D-İdoz",
      "cid:441034"
     ],
     [
      "D-Taloz",
      "cid:441035"
     ],
     [
      "L-Sorboz",
      "cid:439192"
     ],
     [
      "D-Tagatoz",
      "cid:439312"
     ],
     [
      "D-Psikoz (Alluloz)",
      "cid:441036"
     ],
     [
      "L-Fukoz",
      "cid:17106"
     ],
     [
      "L-Ramnoz",
      "cid:25310"
     ],
     [
      "D-Glukozamin",
      "cid:439213"
     ],
     [
      "N-Asetilglukozamin",
      "cid:1738118",
      "Kitin birimi"
     ],
     [
      "D-Galaktozamin",
      "cid:24154"
     ],
     [
      "N-Asetilgalaktozamin",
      "cid:60196345"
     ],
     [
      "N-Asetilnöraminik asit (Sialik asit)",
      "cid:439197"
     ],
     [
      "D-Glukuronik asit",
      "cid:94715"
     ],
     [
      "D-Galakturonik asit",
      "cid:439215",
      "Pektin birimi"
     ],
     [
      "D-Glukonik asit",
      "cid:10690"
     ],
     [
      "Glukono-δ-lakton",
      "cid:7027"
     ],
     [
      "Trehaloz",
      "cid:7427"
     ],
     [
      "İzomaltoz",
      "cid:439193"
     ],
     [
      "Gentiyobiyoz",
      "cid:20056559"
     ],
     [
      "Melibiyoz",
      "cid:440658"
     ],
     [
      "Turanoz",
      "cid:5460935"
     ],
     [
      "Laktuloz",
      "cid:11333"
     ],
     [
      "Rafinoz",
      "cid:439242",
      "Trisakkarit"
     ],
     [
      "Stakiyoz",
      "cid:439531",
      "Tetrasakkarit"
     ],
     [
      "D-Sedoheptuloz",
      "cid:5459879"
     ],
     [
      "Metil α-D-glukopiranozit",
      "cid:64947"
     ],
     [
      "Sukraloz",
      "cid:71485",
      "Tatlandırıcı"
     ],
     [
      "2-Deoksi-D-glukoz",
      "cid:108223"
     ],
     [
      "α-Siklodekstrin",
      "cid:444913"
     ],
     [
      "Maltotrioz",
      "cid:92146"
     ],
     [
      "Kojik asit",
      "cid:3840"
     ]
    ]
   },
   {
    "title": "Fosforlu şekerler ve metabolizma ara ürünleri",
    "items": [
     [
      "Glukoz-1-fosfat",
      "cid:439165",
      "Glikojen yıkımı"
     ],
     [
      "Fruktoz-6-fosfat",
      "cid:69507",
      "Glikoliz"
     ],
     [
      "Fruktoz-1,6-bisfosfat",
      "cid:445555",
      "Glikoliz"
     ],
     [
      "Gliseraldehit-3-fosfat",
      "cid:729",
      "Glikoliz"
     ],
     [
      "Dihidroksiaseton fosfat",
      "cid:668",
      "Glikoliz"
     ],
     [
      "1,3-Bisfosfogliserat",
      "cid:683",
      "Glikoliz"
     ],
     [
      "3-Fosfogliserat",
      "cid:724",
      "Glikoliz"
     ],
     [
      "2-Fosfogliserat",
      "cid:59",
      "Glikoliz"
     ],
     [
      "Fosfoenolpirüvat",
      "cid:1005",
      "Glikoliz"
     ],
     [
      "cis-Akonitik asit",
      "cid:643757",
      "Krebs döngüsü"
     ],
     [
      "İzositrik asit",
      "cid:1198",
      "Krebs döngüsü"
     ],
     [
      "Oksalosüksinik asit",
      "cid:972",
      "Krebs döngüsü"
     ],
     [
      "Argininosüksinik asit",
      "cid:16950",
      "Üre döngüsü"
     ],
     [
      "Karbamoil fosfat",
      "cid:278",
      "Üre döngüsü"
     ],
     [
      "Asetoasetik asit",
      "cid:96",
      "Keton cismi"
     ],
     [
      "β-Hidroksibütirik asit",
      "cid:441",
      "Keton cismi"
     ],
     [
      "6-Fosfoglukonat",
      "cid:91493",
      "Pentoz fosfat yolu"
     ],
     [
      "Riboz-5-fosfat",
      "cid:77982",
      "Pentoz fosfat yolu"
     ],
     [
      "Ribuloz-5-fosfat",
      "cid:439184",
      "Pentoz fosfat yolu"
     ],
     [
      "Ksiluloz-5-fosfat",
      "cid:439190",
      "Pentoz fosfat yolu"
     ],
     [
      "Eritroz-4-fosfat",
      "cid:122357",
      "Pentoz fosfat yolu"
     ],
     [
      "Sedoheptuloz-7-fosfat",
      "cid:165007",
      "Pentoz fosfat yolu"
     ],
     [
      "Ribuloz-1,5-bisfosfat",
      "cid:123658",
      "Calvin döngüsü"
     ],
     [
      "İzopentenil pirofosfat",
      "cid:1195",
      "İzoprenoit yolu"
     ],
     [
      "Dimetilallil pirofosfat",
      "cid:647",
      "İzoprenoit yolu"
     ],
     [
      "Geranil pirofosfat",
      "cid:445995",
      "İzoprenoit yolu"
     ],
     [
      "Farnezil pirofosfat",
      "cid:445713",
      "İzoprenoit yolu"
     ],
     [
      "Metilmalonik asit",
      "cid:487"
     ],
     [
      "Homogentisik asit",
      "cid:780",
      "Alkaptonüri"
     ],
     [
      "Fenilpirüvik asit",
      "cid:997",
      "Fenilketonüri"
     ],
     [
      "Allantoin",
      "cid:204"
     ],
     [
      "Hippürik asit",
      "cid:464"
     ],
     [
      "Bilirubin",
      "cid:5280352",
      "Safra pigmenti"
     ],
     [
      "Biliverdin",
      "cid:5280353"
     ],
     [
      "Porfobilinojen",
      "cid:1021",
      "Hem sentezi"
     ],
     [
      "δ-Aminolevulinik asit",
      "cid:137",
      "Hem sentezi"
     ],
     [
      "Protoporfirin IX",
      "cid:4971"
     ],
     [
      "Gliserol-3-fosfat",
      "cid:754"
     ],
     [
      "Fosfokolin",
      "cid:135437"
     ],
     [
      "UDP-Glukoz",
      "cid:8629",
      "Glikojen sentezi"
     ],
     [
      "PRPP",
      "cid:7339",
      "Nükleotit sentezi"
     ]
    ]
   },
   {
    "title": "Nükleozitler, nükleotitler ve kofaktörler",
    "items": [
     [
      "Guanozin",
      "cid:135398635"
     ],
     [
      "Sitidin",
      "cid:6175"
     ],
     [
      "Üridin",
      "cid:6029"
     ],
     [
      "Timidin",
      "cid:5789"
     ],
     [
      "Deoksiadenozin",
      "cid:13730"
     ],
     [
      "Deoksiguanozin",
      "cid:135398592"
     ],
     [
      "Deoksisitidin",
      "cid:13711"
     ],
     [
      "İnozin",
      "cid:135398641"
     ],
     [
      "Ksantozin",
      "cid:64959"
     ],
     [
      "Psödoüridin",
      "cid:15047"
     ],
     [
      "5-Metilsitozin",
      "cid:65040",
      "Epigenetik"
     ],
     [
      "N6-Metiladenozin",
      "cid:102175"
     ],
     [
      "AMP",
      "cid:6083"
     ],
     [
      "ADP",
      "cid:6022"
     ],
     [
      "GMP",
      "cid:135398631"
     ],
     [
      "GDP",
      "cid:135398619"
     ],
     [
      "GTP",
      "cid:135398633"
     ],
     [
      "CMP",
      "cid:6131"
     ],
     [
      "CTP",
      "cid:6176"
     ],
     [
      "UMP",
      "cid:6030"
     ],
     [
      "UDP",
      "cid:6031"
     ],
     [
      "UTP",
      "cid:6133"
     ],
     [
      "İnozin monofosfat (IMP)",
      "cid:135398640"
     ],
     [
      "dATP",
      "cid:15993"
     ],
     [
      "dGTP",
      "cid:135398599"
     ],
     [
      "dCTP",
      "cid:65091"
     ],
     [
      "dTTP",
      "cid:64968"
     ],
     [
      "cGMP",
      "cid:135398570",
      "İkincil haberci"
     ],
     [
      "NADH",
      "cid:439153",
      "İndirgenmiş koenzim"
     ],
     [
      "NADP⁺",
      "cid:5885"
     ],
     [
      "NADPH",
      "cid:5884"
     ],
     [
      "FMN",
      "cid:643976"
     ],
     [
      "Asetil-KoA",
      "ligand:ACO",
      "Krebs döngüsüne giriş"
     ],
     [
      "Süksinil-KoA",
      "ligand:SCA"
     ],
     [
      "Tetrahidrofolat",
      "cid:135444742"
     ],
     [
      "Tiamin pirofosfat (TPP)",
      "cid:5431"
     ],
     [
      "Piridoksal fosfat (PLP)",
      "cid:1051"
     ],
     [
      "Lipoik asit",
      "cid:6112"
     ],
     [
      "Ubikinon (Koenzim Q10)",
      "cid:5281915"
     ],
     [
      "Menakinon (K2)",
      "cid:14009404"
     ],
     [
      "Plastokinon",
      "cid:5375177"
     ],
     [
      "Hem A",
      "ligand:HEA"
     ]
    ]
   },
   {
    "title": "Lipitler, yağ asitleri ve eikozanoitler",
    "items": [
     [
      "Araşidik asit",
      "cid:10467"
     ],
     [
      "Behenik asit",
      "cid:8215"
     ],
     [
      "Lignoserik asit",
      "cid:11197"
     ],
     [
      "Palmitoleik asit",
      "cid:445638"
     ],
     [
      "Elaidik asit",
      "cid:637517",
      "trans yağ asidi"
     ],
     [
      "Vaksenik asit",
      "cid:5281127"
     ],
     [
      "α-Linolenik asit",
      "cid:5280934",
      "ω-3"
     ],
     [
      "γ-Linolenik asit",
      "cid:5280933",
      "ω-6"
     ],
     [
      "Araşidonik asit",
      "cid:444899",
      "ω-6"
     ],
     [
      "Eikozapentaenoik asit (EPA)",
      "cid:5282847",
      "ω-3"
     ],
     [
      "Dokozahekzaenoik asit (DHA)",
      "cid:445580",
      "ω-3"
     ],
     [
      "Erusik asit",
      "cid:5281116"
     ],
     [
      "Nervonik asit",
      "cid:5281120"
     ],
     [
      "Risinoleik asit",
      "cid:643684"
     ],
     [
      "Prostaglandin E2",
      "cid:5280360"
     ],
     [
      "Prostaglandin F2α",
      "cid:5280363"
     ],
     [
      "Tromboksan A2",
      "cid:5280497"
     ],
     [
      "Lökotrien B4",
      "cid:5280492"
     ],
     [
      "Prostasiklin",
      "cid:5282411"
     ],
     [
      "Anandamit",
      "cid:5281969",
      "Endokannabinoit"
     ],
     [
      "2-Araşidonoilgliserol",
      "cid:5282280"
     ],
     [
      "Sfingozin",
      "cid:5280335"
     ],
     [
      "Seramit",
      "cid:5353456"
     ],
     [
      "Sfingozin-1-fosfat",
      "cid:5283560"
     ],
     [
      "Tripalmitin",
      "cid:11147",
      "Trigliserit"
     ],
     [
      "Triolein",
      "cid:5497163",
      "Trigliserit"
     ],
     [
      "Diaçilgliserol",
      "cid:644078"
     ],
     [
      "POPC",
      "cid:5497103",
      "Fosfolipit"
     ],
     [
      "Trombosit aktive edici faktör",
      "cid:108156"
     ],
     [
      "Farnezol",
      "cid:445070"
     ],
     [
      "Geranilgeraniol",
      "cid:5281365"
     ]
    ]
   },
   {
    "title": "Steroitler",
    "items": [
     [
      "Lanosterol",
      "cid:246983",
      "Kolesterol öncülü"
     ],
     [
      "Skualen",
      "cid:638072"
     ],
     [
      "Ergosterol",
      "cid:444679",
      "Mantar zarı"
     ],
     [
      "Stigmasterol",
      "cid:5280794"
     ],
     [
      "β-Sitosterol",
      "cid:222284"
     ],
     [
      "Kampesterol",
      "cid:173183"
     ],
     [
      "7-Dehidrokolesterol",
      "cid:439423",
      "D vitamini öncülü"
     ],
     [
      "Kolik asit",
      "cid:221493",
      "Safra asidi"
     ],
     [
      "Deoksikolik asit",
      "cid:222528"
     ],
     [
      "Kenodeoksikolik asit",
      "cid:10133"
     ],
     [
      "Litokolik asit",
      "cid:9903"
     ],
     [
      "Glikokolik asit",
      "cid:10140"
     ],
     [
      "Taurokolik asit",
      "cid:6675"
     ],
     [
      "Pregnenolon",
      "cid:8955",
      "Steroit öncülü"
     ],
     [
      "Dehidroepiandrosteron (DHEA)",
      "cid:5881"
     ],
     [
      "Androstenedion",
      "cid:6128"
     ],
     [
      "Dihidrotestosteron",
      "cid:10635"
     ],
     [
      "Östron",
      "cid:5870"
     ],
     [
      "Östriol",
      "cid:5756"
     ],
     [
      "Aldosteron",
      "cid:5839"
     ],
     [
      "Kortikosteron",
      "cid:5753"
     ],
     [
      "Kortizon",
      "cid:222786"
     ],
     [
      "11-Deoksikortizol",
      "cid:440707"
     ],
     [
      "Kalsitriol",
      "cid:5280453",
      "Aktif D vitamini"
     ],
     [
      "Ergokalsiferol (D2)",
      "cid:5280793"
     ],
     [
      "Kalsifediol",
      "cid:5283731"
     ],
     [
      "Ekdizon",
      "cid:19212",
      "Böcek hormonu"
     ]
    ]
   },
   {
    "title": "Vitaminler (genişletilmiş)",
    "items": [
     [
      "Retinal",
      "cid:638015",
      "Görme pigmenti"
     ],
     [
      "Retinoik asit",
      "cid:444795"
     ],
     [
      "Nikotinamit (B3)",
      "cid:936"
     ],
     [
      "Pantotenik asit (B5)",
      "cid:6613"
     ],
     [
      "Piridoksal (B6)",
      "cid:1050"
     ],
     [
      "Piridoksamin (B6)",
      "cid:1052"
     ],
     [
      "Dehidroaskorbik asit",
      "cid:440667"
     ],
     [
      "γ-Tokoferol",
      "cid:92729"
     ],
     [
      "Menadion (K3)",
      "cid:4055"
     ],
     [
      "Menakinon-4",
      "cid:5282367"
     ],
     [
      "Kolin",
      "cid:305"
     ],
     [
      "Kobalamin (B12)",
      "ligand:B12"
     ]
    ]
   },
   {
    "title": "Sinyal molekülleri ve bitki hormonları",
    "items": [
     [
      "Tiramin",
      "cid:5610"
     ],
     [
      "Oktopamin",
      "cid:4581"
     ],
     [
      "Fenetilamin",
      "cid:1001"
     ],
     [
      "Triptamin",
      "cid:1150"
     ],
     [
      "Triiyodotironin (T3)",
      "cid:5920"
     ],
     [
      "İndol-3-asetik asit (Oksin)",
      "cid:802",
      "Bitki hormonu"
     ],
     [
      "Giberellik asit",
      "cid:6466",
      "Bitki hormonu"
     ],
     [
      "Absisik asit",
      "cid:5280896",
      "Bitki hormonu"
     ],
     [
      "Zeatin",
      "cid:449093",
      "Sitokinin"
     ],
     [
      "Kinetin",
      "cid:3830",
      "Sitokinin"
     ],
     [
      "Jasmonik asit",
      "cid:5281166",
      "Bitki hormonu"
     ],
     [
      "Brassinolit",
      "cid:115196",
      "Bitki hormonu"
     ],
     [
      "Strigol",
      "cid:5281396"
     ],
     [
      "Azot monoksit (NO)",
      "cid:145068",
      "Gaz sinyal molekülü"
     ],
     [
      "Hidrojen sülfür",
      "cid:402"
     ],
     [
      "İnositol trifosfat (IP3)",
      "cid:439456",
      "İkincil haberci"
     ],
     [
      "Bombikol",
      "cid:445128",
      "İpek böceği feromonu"
     ],
     [
      "Jüvenil hormon III",
      "cid:5281523"
     ],
     [
      "Oleamit",
      "cid:5283387"
     ]
    ]
   }
  ]
 },
 {
  "id": "dogal",
  "title": "Doğal Ürünler",
  "groups": [
   {
    "title": "Alkaloitler",
    "items": [
     [
      "Kodein",
      "cid:5284371",
      "Afyon alkaloidi"
     ],
     [
      "Tebain",
      "cid:5324289"
     ],
     [
      "Papaverin",
      "cid:4680"
     ],
     [
      "Noskapin",
      "cid:275196"
     ],
     [
      "Kokain",
      "cid:446220",
      "Tropan alkaloidi"
     ],
     [
      "Atropin",
      "cid:174174",
      "Güzelavratotu"
     ],
     [
      "Skopolamin",
      "cid:3000322"
     ],
     [
      "Hiyosiyamin",
      "cid:154417"
     ],
     [
      "Tropin",
      "cid:449293"
     ],
     [
      "Efedrin",
      "cid:9294"
     ],
     [
      "Psödoefedrin",
      "cid:7028"
     ],
     [
      "Meskalin",
      "cid:4076"
     ],
     [
      "Striknin",
      "cid:441071"
     ],
     [
      "Brusin",
      "cid:442021"
     ],
     [
      "Kinidin",
      "cid:441074"
     ],
     [
      "Sinkonin",
      "cid:90454"
     ],
     [
      "Reserpin",
      "cid:5770"
     ],
     [
      "Vinkristin",
      "cid:5978"
     ],
     [
      "Vinblastin",
      "cid:13342"
     ],
     [
      "Kolşisin",
      "cid:6167",
      "Gut tedavisi"
     ],
     [
      "Berberin",
      "cid:2353"
     ],
     [
      "Sanguinarin",
      "cid:5154"
     ],
     [
      "Piperin",
      "cid:638024",
      "Karabiber"
     ],
     [
      "Emetin",
      "cid:10219"
     ],
     [
      "Fizostigmin",
      "cid:5983"
     ],
     [
      "Galantamin",
      "cid:9651"
     ],
     [
      "Huperzin A",
      "cid:854026"
     ],
     [
      "Lobelin",
      "cid:101616"
     ],
     [
      "Sparteyin",
      "cid:644020"
     ],
     [
      "Lupinin",
      "cid:91461"
     ],
     [
      "Koniin",
      "cid:441072",
      "Baldıran"
     ],
     [
      "Arekolin",
      "cid:2230"
     ],
     [
      "Pilokarpin",
      "cid:5910"
     ],
     [
      "Harmin",
      "cid:5280953"
     ],
     [
      "Harmalin",
      "cid:3564"
     ],
     [
      "Yohimbin",
      "cid:8969"
     ],
     [
      "Ergotamin",
      "cid:8223",
      "Çavdar mahmuzu"
     ],
     [
      "Liserjik asit",
      "cid:6717"
     ],
     [
      "Sitizin",
      "cid:10235"
     ],
     [
      "Kamptotesin",
      "cid:24360"
     ],
     [
      "Tubokürarin",
      "cid:6000",
      "Kürar"
     ],
     [
      "Anabazin",
      "cid:205586"
     ],
     [
      "Katinon",
      "cid:62258"
     ],
     [
      "Muskarin",
      "cid:9308",
      "Mantar alkaloidi"
     ],
     [
      "Muskimol",
      "cid:4266"
     ],
     [
      "İbotenik asit",
      "cid:1233"
     ],
     [
      "Solanin",
      "cid:30185",
      "Patates"
     ],
     [
      "Tomatin",
      "cid:28523"
     ],
     [
      "Trigonelin",
      "cid:5570"
     ],
     [
      "Hordenin",
      "cid:68313"
     ],
     [
      "Gramin",
      "cid:6890"
     ],
     [
      "Evodiamin",
      "cid:442088"
     ],
     [
      "Matrin",
      "cid:91466"
     ],
     [
      "Sinomenin",
      "cid:5459308"
     ],
     [
      "Boldin",
      "cid:10154"
     ],
     [
      "Glausin",
      "cid:16754"
     ]
    ]
   },
   {
    "title": "Terpenler ve terpenoitler",
    "items": [
     [
      "α-Pinen",
      "cid:6654",
      "Çam"
     ],
     [
      "β-Pinen",
      "cid:14896"
     ],
     [
      "Kamfen",
      "cid:6616"
     ],
     [
      "Mirsen",
      "cid:31253"
     ],
     [
      "Linalool",
      "cid:6549",
      "Lavanta"
     ],
     [
      "Geraniol",
      "cid:637566",
      "Gül"
     ],
     [
      "Nerol",
      "cid:643820"
     ],
     [
      "Sitronellol",
      "cid:8842"
     ],
     [
      "Ökaliptol (1,8-Sineol)",
      "cid:2758",
      "Okaliptüs"
     ],
     [
      "α-Terpineol",
      "cid:17100"
     ],
     [
      "Borneol",
      "cid:64685"
     ],
     [
      "Fenkon",
      "cid:14525",
      "Rezene"
     ],
     [
      "Sabinen",
      "cid:18818"
     ],
     [
      "3-Karen",
      "cid:26049"
     ],
     [
      "α-Fellandren",
      "cid:7460"
     ],
     [
      "γ-Terpinen",
      "cid:7461"
     ],
     [
      "Terpinolen",
      "cid:11463"
     ],
     [
      "β-Farnesen",
      "cid:5281517"
     ],
     [
      "α-Bisabolol",
      "cid:1549992",
      "Papatya"
     ],
     [
      "β-Karyofilen",
      "cid:5281515",
      "Karabiber"
     ],
     [
      "α-Humulen",
      "cid:5281520",
      "Şerbetçiotu"
     ],
     [
      "Zingiberen",
      "cid:92776",
      "Zencefil"
     ],
     [
      "Santonin",
      "cid:221071"
     ],
     [
      "Nootkaton",
      "cid:1268142",
      "Greyfurt"
     ],
     [
      "Paçuli alkolü",
      "cid:10955174"
     ],
     [
      "Sedrol",
      "cid:65575",
      "Sedir"
     ],
     [
      "Valensen",
      "cid:9855795",
      "Portakal"
     ],
     [
      "Fitol",
      "cid:5280435"
     ],
     [
      "Abietik asit",
      "cid:10569",
      "Reçine"
     ],
     [
      "Likopen",
      "cid:446925",
      "Domates"
     ],
     [
      "Lutein",
      "cid:5281243"
     ],
     [
      "Zeaksantin",
      "cid:5280899"
     ],
     [
      "Astaksantin",
      "cid:5281224",
      "Somon"
     ],
     [
      "Kantaksantin",
      "cid:5281227"
     ],
     [
      "Krosetin",
      "cid:5281232",
      "Safran"
     ],
     [
      "Biksin",
      "cid:5281226"
     ],
     [
      "Ginkgolit B",
      "cid:11973122"
     ],
     [
      "Forskolin",
      "cid:47936"
     ],
     [
      "Steviol",
      "cid:452967"
     ],
     [
      "Steviyozit",
      "cid:442089",
      "Stevya"
     ],
     [
      "Glisirizik asit",
      "cid:14982",
      "Meyan kökü"
     ],
     [
      "Oleanolik asit",
      "cid:10494",
      "Zeytin"
     ],
     [
      "Ursolik asit",
      "cid:64945"
     ],
     [
      "Betulin",
      "cid:72326",
      "Huş ağacı"
     ],
     [
      "Betulinik asit",
      "cid:64971"
     ],
     [
      "Paklitaksel (Taksol)",
      "cid:36314",
      "Porsuk ağacı"
     ],
     [
      "Karnosol",
      "cid:442009",
      "Biberiye"
     ],
     [
      "Tuyon",
      "cid:261491",
      "Pelin"
     ],
     [
      "Pulegon",
      "cid:442495",
      "Yarpuz"
     ],
     [
      "Perillaldehit",
      "cid:16441"
     ],
     [
      "Safranal",
      "cid:61041",
      "Safran"
     ]
    ]
   },
   {
    "title": "Fenolikler ve flavonoitler",
    "items": [
     [
      "Kuersetin",
      "cid:5280343",
      "Soğan"
     ],
     [
      "Kempferol",
      "cid:5280863"
     ],
     [
      "Mirisetin",
      "cid:5281672"
     ],
     [
      "Luteolin",
      "cid:5280445"
     ],
     [
      "Apigenin",
      "cid:5280443",
      "Papatya"
     ],
     [
      "Krisin",
      "cid:5281607"
     ],
     [
      "Naringenin",
      "cid:439246",
      "Greyfurt"
     ],
     [
      "Hesperetin",
      "cid:72281",
      "Portakal"
     ],
     [
      "Hesperidin",
      "cid:10621"
     ],
     [
      "Naringin",
      "cid:442428"
     ],
     [
      "Rutin",
      "cid:5280805"
     ],
     [
      "Kateşin",
      "cid:9064",
      "Yeşil çay"
     ],
     [
      "Epikateşin",
      "cid:72276"
     ],
     [
      "Epigallokateşin gallat (EGCG)",
      "cid:65064",
      "Yeşil çay"
     ],
     [
      "Genistein",
      "cid:5280961",
      "Soya"
     ],
     [
      "Daidzein",
      "cid:5281708",
      "Soya"
     ],
     [
      "Siyanidin",
      "cid:128861",
      "Antosiyanidin"
     ],
     [
      "Delfinidin",
      "cid:128853"
     ],
     [
      "Pelargonidin",
      "cid:440832"
     ],
     [
      "Malvidin",
      "cid:159287",
      "Kırmızı şarap"
     ],
     [
      "Resveratrol",
      "cid:445154",
      "Üzüm"
     ],
     [
      "Pterostilben",
      "cid:5281727"
     ],
     [
      "Kurkumin",
      "cid:969516",
      "Zerdeçal"
     ],
     [
      "Gingerol",
      "cid:442793",
      "Zencefil"
     ],
     [
      "Şogaol",
      "cid:5281794"
     ],
     [
      "Rozmarinik asit",
      "cid:5281792",
      "Biberiye"
     ],
     [
      "Ellajik asit",
      "cid:5281855",
      "Nar"
     ],
     [
      "Salisin",
      "cid:439503",
      "Söğüt"
     ],
     [
      "Arbutin",
      "cid:440936"
     ],
     [
      "Hidroksitirozol",
      "cid:82755",
      "Zeytinyağı"
     ],
     [
      "Oleuropein",
      "cid:5281544",
      "Zeytin"
     ],
     [
      "Tirozol",
      "cid:10393"
     ],
     [
      "Sesamol",
      "cid:68289",
      "Susam"
     ],
     [
      "Sesamin",
      "cid:72307"
     ],
     [
      "Podofilotoksin",
      "cid:10607"
     ],
     [
      "Kumestrol",
      "cid:5281707"
     ],
     [
      "Silibinin",
      "cid:31553",
      "Deve dikeni"
     ],
     [
      "Emodin",
      "cid:3220"
     ],
     [
      "Aloe-emodin",
      "cid:10207"
     ],
     [
      "Juglon",
      "cid:3806",
      "Ceviz"
     ],
     [
      "Plumbajin",
      "cid:10205"
     ],
     [
      "Lawson",
      "cid:6755",
      "Kına"
     ],
     [
      "Honokiol",
      "cid:72303"
     ],
     [
      "Magnolol",
      "cid:72300"
     ],
     [
      "Anetol",
      "cid:637563",
      "Anason"
     ],
     [
      "Estragol",
      "cid:8815",
      "Tarhun"
     ],
     [
      "Miristisin",
      "cid:4276",
      "Muskat"
     ],
     [
      "Safrol",
      "cid:5144"
     ],
     [
      "Apiol",
      "cid:10659",
      "Maydanoz"
     ],
     [
      "Karnosik asit",
      "cid:65126"
     ]
    ]
   },
   {
    "title": "Pigmentler ve boyalar",
    "items": [
     [
      "Alizarin",
      "cid:6293",
      "Kökboya"
     ],
     [
      "Purpurin",
      "cid:6683"
     ],
     [
      "İndigo",
      "cid:10215",
      "Çivit"
     ],
     [
      "İndirubin",
      "cid:10177"
     ],
     [
      "Tyr moru (6,6'-dibromoindigo)",
      "cid:177057"
     ],
     [
      "Hiperisin",
      "cid:3663",
      "Sarı kantaron"
     ],
     [
      "Klorofil b",
      "cid:11593175"
     ],
     [
      "Bakteriyoklorofil a",
      "ligand:BCL"
     ],
     [
      "β-Kriptoksantin",
      "cid:5281235"
     ],
     [
      "Kapsantin",
      "cid:5281228",
      "Kırmızı biber"
     ],
     [
      "Betanin",
      "cid:6540685",
      "Pancar"
     ],
     [
      "Karminik asit",
      "cid:10255083",
      "Karmin"
     ],
     [
      "Floresein",
      "cid:16850"
     ],
     [
      "Eozin Y",
      "cid:11048"
     ],
     [
      "Metilen mavisi",
      "cid:6099"
     ],
     [
      "Kristal viyole",
      "cid:11057",
      "Gram boyası"
     ],
     [
      "Fenolftalein",
      "cid:4764",
      "Asit-baz indikatörü"
     ],
     [
      "Metil oranj",
      "cid:23673835",
      "Asit-baz indikatörü"
     ],
     [
      "Bromotimol mavisi",
      "cid:6450",
      "Asit-baz indikatörü"
     ],
     [
      "Kongo kırmızısı",
      "cid:11313"
     ],
     [
      "Rodamin B",
      "cid:6694"
     ],
     [
      "Malakit yeşili",
      "cid:11294"
     ],
     [
      "Moveyin",
      "cid:10049441",
      "İlk sentetik boya"
     ],
     [
      "Tartrazin",
      "cid:164825",
      "Gıda boyası"
     ],
     [
      "Allura kırmızısı",
      "cid:33258",
      "Gıda boyası"
     ],
     [
      "Parlak mavi FCF",
      "cid:19700",
      "Gıda boyası"
     ]
    ]
   },
   {
    "title": "Doğal toksinler",
    "items": [
     [
      "Tetrodotoksin",
      "cid:11174599",
      "Balon balığı"
     ],
     [
      "Saksitoksin",
      "cid:56947150",
      "Kırmızı gelgit"
     ],
     [
      "Aflatoksin B1",
      "cid:186907",
      "Küf toksini"
     ],
     [
      "Okratoksin A",
      "cid:442530"
     ],
     [
      "Patulin",
      "cid:4696"
     ],
     [
      "Zearalenon",
      "cid:5281576"
     ],
     [
      "Deoksinivalenol",
      "cid:40024"
     ],
     [
      "Amigdalin",
      "cid:656516",
      "Acı badem"
     ],
     [
      "Digitoksin",
      "cid:441207",
      "Yüksük otu"
     ],
     [
      "Digoksin",
      "cid:2724385",
      "Yüksük otu"
     ],
     [
      "Ouabain",
      "cid:439501"
     ],
     [
      "Akonitin",
      "cid:245005",
      "Kurtboğan"
     ],
     [
      "Sikutoksin",
      "cid:25265910"
     ],
     [
      "Anatoksin-a",
      "cid:3034748"
     ],
     [
      "Domoik asit",
      "cid:5282253"
     ],
     [
      "Gosipol",
      "cid:3503",
      "Pamuk"
     ],
     [
      "Nodularin",
      "cid:14217092"
     ],
     [
      "Kantaridin",
      "cid:5944",
      "Kınkanatlı böcek"
     ],
     [
      "Grayanotoksin I",
      "cid:9548612",
      "Deli bal"
     ]
    ]
   }
  ]
 },
 {
  "id": "ilac",
  "title": "İlaçlar",
  "groups": [
   {
    "title": "Ağrı kesiciler ve antiinflamatuvarlar",
    "items": [
     [
      "Naproksen",
      "cid:156391"
     ],
     [
      "Diklofenak",
      "cid:3033"
     ],
     [
      "Ketoprofen",
      "cid:3825"
     ],
     [
      "Flurbiprofen",
      "cid:3394"
     ],
     [
      "İndometazin",
      "cid:3715"
     ],
     [
      "Piroksikam",
      "cid:54676228"
     ],
     [
      "Meloksikam",
      "cid:54677470"
     ],
     [
      "Selekoksib",
      "cid:2662"
     ],
     [
      "Etorikoksib",
      "cid:123619"
     ],
     [
      "Metamizol",
      "cid:3111"
     ],
     [
      "Mefenamik asit",
      "cid:4044"
     ],
     [
      "Ketorolak",
      "cid:3826"
     ],
     [
      "Etodolak",
      "cid:3308"
     ],
     [
      "Nabumeton",
      "cid:4409"
     ],
     [
      "Deksketoprofen",
      "cid:667550"
     ],
     [
      "Salisilik asit",
      "cid:338"
     ]
    ]
   },
   {
    "title": "Opioitler ve antagonistleri",
    "items": [
     [
      "Fentanil",
      "cid:3345"
     ],
     [
      "Tramadol",
      "cid:33741"
     ],
     [
      "Oksikodon",
      "cid:5284603"
     ],
     [
      "Hidrokodon",
      "cid:5284569"
     ],
     [
      "Hidromorfon",
      "cid:5284570"
     ],
     [
      "Metadon",
      "cid:4095"
     ],
     [
      "Buprenorfin",
      "cid:644073"
     ],
     [
      "Nalokson",
      "cid:5284596"
     ],
     [
      "Naltrekson",
      "cid:5360515"
     ],
     [
      "Petidin",
      "cid:4058"
     ],
     [
      "Tapentadol",
      "cid:9838022"
     ],
     [
      "Remifentanil",
      "cid:60815"
     ],
     [
      "Nalbufin",
      "cid:5311304"
     ]
    ]
   },
   {
    "title": "Antibiyotikler",
    "items": [
     [
      "Penisilin V",
      "cid:6869"
     ],
     [
      "Ampisilin",
      "cid:6249"
     ],
     [
      "Kloksasilin",
      "cid:6098"
     ],
     [
      "Piperacillin",
      "cid:43672"
     ],
     [
      "Sefaleksin",
      "cid:27447"
     ],
     [
      "Sefazolin",
      "cid:33255"
     ],
     [
      "Sefuroksim",
      "cid:5479529"
     ],
     [
      "Seftriakson",
      "cid:5479530"
     ],
     [
      "Sefotaksim",
      "cid:5742673"
     ],
     [
      "Seftazidim",
      "cid:5481173"
     ],
     [
      "Sefepim",
      "cid:5479537"
     ],
     [
      "Sefiksim",
      "cid:5362065"
     ],
     [
      "Meropenem",
      "cid:441130"
     ],
     [
      "İmipenem",
      "cid:104838"
     ],
     [
      "Ertapenem",
      "cid:150610"
     ],
     [
      "Aztreonam",
      "cid:5742832"
     ],
     [
      "Klavulanik asit",
      "cid:5280980"
     ],
     [
      "Sulbaktam",
      "cid:130313"
     ],
     [
      "Tazobaktam",
      "cid:123630"
     ],
     [
      "Vankomisin",
      "cid:14969"
     ],
     [
      "Gentamisin",
      "cid:72395"
     ],
     [
      "Streptomisin",
      "cid:19649"
     ],
     [
      "Amikasin",
      "cid:37768"
     ],
     [
      "Tobramisin",
      "cid:36294"
     ],
     [
      "Neomisin",
      "cid:8378"
     ],
     [
      "Kanamisin",
      "cid:6032"
     ],
     [
      "Eritromisin A",
      "cid:12560"
     ],
     [
      "Azitromisin",
      "cid:447043"
     ],
     [
      "Klaritromisin",
      "cid:84029"
     ],
     [
      "Tetrasiklin",
      "cid:54675776"
     ],
     [
      "Doksisiklin",
      "cid:54671203"
     ],
     [
      "Minosiklin",
      "cid:54675783"
     ],
     [
      "Tigesiklin",
      "cid:54686904"
     ],
     [
      "Kloramfenikol",
      "cid:5959"
     ],
     [
      "Klindamisin",
      "cid:446598"
     ],
     [
      "Linkomisin",
      "cid:3000540"
     ],
     [
      "Linezolid",
      "cid:441401"
     ],
     [
      "Siprofloksasin",
      "cid:2764"
     ],
     [
      "Levofloksasin",
      "cid:149096"
     ],
     [
      "Moksifloksasin",
      "cid:152946"
     ],
     [
      "Ofloksasin",
      "cid:4583"
     ],
     [
      "Norfloksasin",
      "cid:4539"
     ],
     [
      "Nalidiksik asit",
      "cid:4421"
     ],
     [
      "Sulfametoksazol",
      "cid:5329"
     ],
     [
      "Trimetoprim",
      "cid:5578"
     ],
     [
      "Sulfadiazin",
      "cid:5215"
     ],
     [
      "Sülfanilamit",
      "cid:5333",
      "İlk sülfonamit"
     ],
     [
      "Nitrofurantoin",
      "cid:6604200"
     ],
     [
      "Metronidazol",
      "cid:4173"
     ],
     [
      "Rifampisin",
      "cid:135398735"
     ],
     [
      "İzoniazid",
      "cid:3767"
     ],
     [
      "Etambutol",
      "cid:14052"
     ],
     [
      "Pirazinamid",
      "cid:1046"
     ],
     [
      "Fosfomisin",
      "cid:446987"
     ],
     [
      "Fusidik asit",
      "cid:3000226"
     ],
     [
      "Mupirosin",
      "cid:446596"
     ],
     [
      "Daptomisin",
      "cid:21585658"
     ],
     [
      "Dapson",
      "cid:2955"
     ]
    ]
   },
   {
    "title": "Antifungaller",
    "items": [
     [
      "Flukonazol",
      "cid:3365"
     ],
     [
      "İtrakonazol",
      "cid:55283"
     ],
     [
      "Ketokonazol",
      "cid:47576"
     ],
     [
      "Vorikonazol",
      "cid:71616"
     ],
     [
      "Posakonazol",
      "cid:468595"
     ],
     [
      "Klotrimazol",
      "cid:2812"
     ],
     [
      "Mikonazol",
      "cid:4189"
     ],
     [
      "Terbinafin",
      "cid:1549008"
     ],
     [
      "Nistatin",
      "cid:6433272"
     ],
     [
      "Amfoterisin B",
      "cid:5280965"
     ],
     [
      "Griseofulvin",
      "cid:441140"
     ],
     [
      "Flusitozin",
      "cid:3366"
     ],
     [
      "Kaspofungin",
      "cid:16119814"
     ]
    ]
   },
   {
    "title": "Antiviraller",
    "items": [
     [
      "Asiklovir",
      "cid:135398513"
     ],
     [
      "Valasiklovir",
      "cid:135398742"
     ],
     [
      "Gansiklovir",
      "cid:135398740"
     ],
     [
      "Oseltamivir",
      "cid:65028"
     ],
     [
      "Zanamivir",
      "cid:60855"
     ],
     [
      "Zidovudin",
      "cid:35370"
     ],
     [
      "Lamivudin",
      "cid:60825"
     ],
     [
      "Tenofovir dizoproksil",
      "cid:5481350"
     ],
     [
      "Emtrisitabin",
      "cid:60877"
     ],
     [
      "Efavirenz",
      "cid:64139"
     ],
     [
      "Nevirapin",
      "cid:4463"
     ],
     [
      "Ritonavir",
      "cid:392622"
     ],
     [
      "Lopinavir",
      "cid:92727"
     ],
     [
      "Darunavir",
      "cid:213039"
     ],
     [
      "Atazanavir",
      "cid:148192"
     ],
     [
      "Raltegravir",
      "cid:54671008"
     ],
     [
      "Dolutegravir",
      "cid:54726191"
     ],
     [
      "Sofosbuvir",
      "cid:45375808"
     ],
     [
      "Ribavirin",
      "cid:37542"
     ],
     [
      "Remdesivir",
      "cid:121304016"
     ],
     [
      "Favipiravir",
      "cid:492405"
     ],
     [
      "Amantadin",
      "cid:2130"
     ],
     [
      "Rimantadin",
      "cid:5071"
     ],
     [
      "PF-07321332",
      "cid:155903259"
     ],
     [
      "Molnupiravir",
      "cid:145996610"
     ],
     [
      "Baloksavir marboksil",
      "cid:124081896"
     ],
     [
      "Abakavir",
      "cid:441300"
     ],
     [
      "Entekavir",
      "cid:135398508"
     ]
    ]
   },
   {
    "title": "Antiparaziter ve sıtma ilaçları",
    "items": [
     [
      "Klorokin",
      "cid:2719"
     ],
     [
      "Hidroksiklorokin",
      "cid:3652"
     ],
     [
      "Meflokin",
      "cid:4046"
     ],
     [
      "Primakin",
      "cid:4908"
     ],
     [
      "Artemeter",
      "cid:68911"
     ],
     [
      "Artesunat",
      "cid:6917864"
     ],
     [
      "İvermektin",
      "cid:6321424"
     ],
     [
      "Albendazol",
      "cid:2082"
     ],
     [
      "Mebendazol",
      "cid:4030"
     ],
     [
      "Prazikuantel",
      "cid:4891"
     ],
     [
      "Pirimetamin",
      "cid:4993"
     ],
     [
      "Atovakuon",
      "cid:74989"
     ],
     [
      "Niklozamit",
      "cid:4477"
     ],
     [
      "Pirantel",
      "cid:708857"
     ],
     [
      "Lumefantrin",
      "cid:6437380"
     ]
    ]
   },
   {
    "title": "Kalp ve damar ilaçları",
    "items": [
     [
      "Atenolol",
      "cid:2249"
     ],
     [
      "Beloc",
      "cid:4171"
     ],
     [
      "Propranolol",
      "cid:4946"
     ],
     [
      "Bisoprolol",
      "cid:2405"
     ],
     [
      "Karvedilol",
      "cid:2585"
     ],
     [
      "Nebivolol",
      "cid:71301"
     ],
     [
      "Labetalol",
      "cid:3869"
     ],
     [
      "Amlodipin",
      "cid:2162"
     ],
     [
      "Nifedipin",
      "cid:4485"
     ],
     [
      "Diltiazem",
      "cid:39186"
     ],
     [
      "Verapamil",
      "cid:2520"
     ],
     [
      "Kaptopril",
      "cid:44093"
     ],
     [
      "Enalapril",
      "cid:5388962"
     ],
     [
      "Lisinopril",
      "cid:5362119"
     ],
     [
      "Ramipril",
      "cid:5362129"
     ],
     [
      "Perindopril",
      "cid:107807"
     ],
     [
      "Losartan",
      "cid:3961"
     ],
     [
      "Valsartan",
      "cid:60846"
     ],
     [
      "Kandesartan",
      "cid:2541"
     ],
     [
      "İrbesartan",
      "cid:3749"
     ],
     [
      "Telmisartan",
      "cid:65999"
     ],
     [
      "Olmesartan",
      "cid:158781"
     ],
     [
      "Hidroklorotiyazid",
      "cid:3639"
     ],
     [
      "Klortalidon",
      "cid:2732"
     ],
     [
      "İndapamid",
      "cid:3702"
     ],
     [
      "Furosemid",
      "cid:3440"
     ],
     [
      "Torasemid",
      "cid:41781"
     ],
     [
      "Bumetanid",
      "cid:2471"
     ],
     [
      "Spironolakton",
      "cid:5833"
     ],
     [
      "Eplerenon",
      "cid:443872"
     ],
     [
      "Amilorid",
      "cid:16231"
     ],
     [
      "Triamteren",
      "cid:5546"
     ],
     [
      "Asetazolamid",
      "cid:1986"
     ],
     [
      "Amiodaron",
      "cid:2157"
     ],
     [
      "Sotalol",
      "cid:5253"
     ],
     [
      "Flekainid",
      "cid:3356"
     ],
     [
      "Propafenon",
      "cid:4932"
     ],
     [
      "Lidokain",
      "cid:3676"
     ],
     [
      "Prokainamit",
      "cid:4913"
     ],
     [
      "İzosorbid dinitrat",
      "cid:6883"
     ],
     [
      "İzosorbid mononitrat",
      "cid:27661"
     ],
     [
      "Hidralazin",
      "cid:3637"
     ],
     [
      "Minoksidil",
      "cid:4201"
     ],
     [
      "Klonidin",
      "cid:2803"
     ],
     [
      "Metildopa",
      "cid:38853"
     ],
     [
      "Doksazosin",
      "cid:3157"
     ],
     [
      "Prazosin",
      "cid:4893"
     ],
     [
      "Tadalafil",
      "cid:110635"
     ],
     [
      "Vardenafil",
      "cid:135400189"
     ],
     [
      "Simvastatin",
      "cid:54454"
     ],
     [
      "Rosuvastatin",
      "cid:446157"
     ],
     [
      "Pravastatin",
      "cid:54687"
     ],
     [
      "Lovastatin",
      "cid:53232"
     ],
     [
      "Fluvastatin",
      "cid:1548972"
     ],
     [
      "Pitavastatin",
      "cid:5282452"
     ],
     [
      "Ezetimib",
      "cid:150311"
     ],
     [
      "Fenofibrat",
      "cid:3339"
     ],
     [
      "Gemfibrozil",
      "cid:3463"
     ],
     [
      "Varfarin",
      "cid:54678486"
     ],
     [
      "Rivaroksaban",
      "cid:9875401"
     ],
     [
      "Apiksaban",
      "cid:10182969"
     ],
     [
      "Edoksaban",
      "cid:10280735"
     ],
     [
      "Dabigatran",
      "cid:216210"
     ],
     [
      "Klopidogrel",
      "cid:60606"
     ],
     [
      "Prasugrel",
      "cid:6918456"
     ],
     [
      "Ticagrelor",
      "cid:9871419"
     ],
     [
      "Dipiridamol",
      "cid:3108"
     ],
     [
      "Silostazol",
      "cid:2754"
     ],
     [
      "Ranolazin",
      "cid:56959"
     ],
     [
      "İvabradin",
      "cid:132999"
     ],
     [
      "Sakubitril",
      "cid:9811834"
     ],
     [
      "Aliskiren",
      "cid:5493444"
     ],
     [
      "Traneksamik asit",
      "cid:5526"
     ],
     [
      "Dobutamin",
      "cid:36811"
     ],
     [
      "Milrinon",
      "cid:4197"
     ]
    ]
   },
   {
    "title": "Diyabet ve metabolizma ilaçları",
    "items": [
     [
      "Glibenklamid",
      "cid:3488"
     ],
     [
      "Gliklazid",
      "cid:3475"
     ],
     [
      "Glimepirid",
      "cid:3476"
     ],
     [
      "Glipizid",
      "cid:3478"
     ],
     [
      "Pioglitazon",
      "cid:4829"
     ],
     [
      "Rosiglitazon",
      "cid:77999"
     ],
     [
      "Sitagliptin",
      "cid:4369359"
     ],
     [
      "Vildagliptin",
      "cid:6918537"
     ],
     [
      "Saksagliptin",
      "cid:11243969"
     ],
     [
      "Linagliptin",
      "cid:10096344"
     ],
     [
      "Empagliflozin",
      "cid:11949646"
     ],
     [
      "Dapagliflozin",
      "cid:9887712"
     ],
     [
      "Kanagliflozin",
      "cid:24812758"
     ],
     [
      "Akarboz",
      "cid:9811704"
     ],
     [
      "Repaglinid",
      "cid:65981"
     ],
     [
      "Nateglinid",
      "cid:5311309"
     ],
     [
      "Orlistat",
      "cid:3034010"
     ],
     [
      "Allopurinol",
      "cid:135401907"
     ],
     [
      "Febuksostat",
      "cid:134018"
     ],
     [
      "Probenesid",
      "cid:4911"
     ],
     [
      "Alendronik asit",
      "cid:2088"
     ],
     [
      "Risedronik asit",
      "cid:5245"
     ],
     [
      "Zoledronik asit",
      "cid:68740"
     ],
     [
      "Sinakalset",
      "cid:156419"
     ]
    ]
   },
   {
    "title": "Sindirim sistemi ilaçları",
    "items": [
     [
      "Omeprazol",
      "cid:4594"
     ],
     [
      "Esomeprazol",
      "cid:9568614"
     ],
     [
      "Lansoprazol",
      "cid:3883"
     ],
     [
      "Pantoprazol",
      "cid:4679"
     ],
     [
      "Rabeprazol",
      "cid:5029"
     ],
     [
      "Ranitidin",
      "cid:3001055"
     ],
     [
      "Famotidin",
      "cid:5702160"
     ],
     [
      "Simetidin",
      "cid:2756"
     ],
     [
      "Metoklopramid",
      "cid:4168"
     ],
     [
      "Domperidon",
      "cid:3151"
     ],
     [
      "Ondansetron",
      "cid:4595"
     ],
     [
      "Granisetron",
      "cid:5284566"
     ],
     [
      "Aprepitant",
      "cid:135413536"
     ],
     [
      "Loperamid",
      "cid:3955"
     ],
     [
      "Bisakodil",
      "cid:2391"
     ],
     [
      "Mesalazin",
      "cid:4075"
     ],
     [
      "Sulfasalazin",
      "cid:5339"
     ],
     [
      "Ursodeoksikolik asit",
      "cid:31401"
     ],
     [
      "Misoprostol",
      "cid:5282381"
     ],
     [
      "Simetikon",
      "cid:6433516"
     ],
     [
      "Trimebutin",
      "cid:5573"
     ]
    ]
   },
   {
    "title": "Solunum ve alerji ilaçları",
    "items": [
     [
      "Salbutamol",
      "cid:2083"
     ],
     [
      "Terbutalin",
      "cid:5403"
     ],
     [
      "Salmeterol",
      "cid:5152"
     ],
     [
      "Formoterol",
      "cid:3410"
     ],
     [
      "Tiotropyum",
      "cid:5487427"
     ],
     [
      "İpratropyum",
      "cid:657309"
     ],
     [
      "Montelukast",
      "cid:5281040"
     ],
     [
      "Budezonid",
      "cid:5281004"
     ],
     [
      "Flutikason propionat",
      "cid:444036"
     ],
     [
      "Beklometazon",
      "cid:21700"
     ],
     [
      "Setirizin",
      "cid:2678"
     ],
     [
      "Levosetirizin",
      "cid:1549000"
     ],
     [
      "Loratadin",
      "cid:3957"
     ],
     [
      "Desloratadin",
      "cid:124087"
     ],
     [
      "Feksofenadin",
      "cid:3348"
     ],
     [
      "Difenhidramin",
      "cid:3100"
     ],
     [
      "Klorfenamin",
      "cid:2725"
     ],
     [
      "Prometazin",
      "cid:4927"
     ],
     [
      "Hidroksizin",
      "cid:3658"
     ],
     [
      "Dekstrometorfan",
      "cid:5360696"
     ],
     [
      "Guaifenesin",
      "cid:3516"
     ],
     [
      "Ambroksol",
      "cid:2132"
     ],
     [
      "Bromheksin",
      "cid:2442"
     ],
     [
      "Ksilometazolin",
      "cid:5709"
     ],
     [
      "Oksimetazolin",
      "cid:4636"
     ]
    ]
   },
   {
    "title": "Sinir sistemi ve psikiyatri ilaçları",
    "items": [
     [
      "Diazepam",
      "cid:3016"
     ],
     [
      "Lorazepam",
      "cid:3958"
     ],
     [
      "Alprazolam",
      "cid:2118"
     ],
     [
      "Klonazepam",
      "cid:2802"
     ],
     [
      "Midazolam",
      "cid:4192"
     ],
     [
      "Oksazepam",
      "cid:4616"
     ],
     [
      "Zolpidem",
      "cid:5732"
     ],
     [
      "Buspiron",
      "cid:2477"
     ],
     [
      "Fluoksetin",
      "cid:3386"
     ],
     [
      "Sertralin",
      "cid:68617"
     ],
     [
      "Paroksetin",
      "cid:43815"
     ],
     [
      "Sitalopram",
      "cid:2771"
     ],
     [
      "Essitalopram",
      "cid:146570"
     ],
     [
      "Fluvoksamin",
      "cid:5324346"
     ],
     [
      "Venlafaksin",
      "cid:5656"
     ],
     [
      "Duloksetinin",
      "cid:60835"
     ],
     [
      "Bupropion",
      "cid:444"
     ],
     [
      "Mirtazapin",
      "cid:4205"
     ],
     [
      "Trazodon",
      "cid:5533"
     ],
     [
      "Amitriptilin",
      "cid:2160"
     ],
     [
      "İmipramin",
      "cid:3696"
     ],
     [
      "Klomipramin",
      "cid:2801"
     ],
     [
      "Nortriptilin",
      "cid:4543"
     ],
     [
      "Moklobemid",
      "cid:4235"
     ],
     [
      "Vortioxetine",
      "cid:9966051"
     ],
     [
      "Agomelatin",
      "cid:82148"
     ],
     [
      "Haloperidol",
      "cid:3559"
     ],
     [
      "Klorpromazin",
      "cid:2726"
     ],
     [
      "Risperidon",
      "cid:5073"
     ],
     [
      "Olanzapin",
      "cid:135398745"
     ],
     [
      "Ketiapin",
      "cid:5002"
     ],
     [
      "Aripiprazol",
      "cid:60795"
     ],
     [
      "Klozapin",
      "cid:135398737"
     ],
     [
      "Ziprasidon",
      "cid:60854"
     ],
     [
      "Paliperidon",
      "cid:115237"
     ],
     [
      "Fenitoin",
      "cid:1775"
     ],
     [
      "Karbamazepin",
      "cid:2554"
     ],
     [
      "Okskarbazepin",
      "cid:34312"
     ],
     [
      "Valproik asit",
      "cid:3121"
     ],
     [
      "Lamotrijin",
      "cid:3878"
     ],
     [
      "Levetirasetam",
      "cid:5284583"
     ],
     [
      "Topiramat",
      "cid:5284627"
     ],
     [
      "Gabapentin",
      "cid:3446"
     ],
     [
      "Pregabalin",
      "cid:5486971"
     ],
     [
      "Etosüksimid",
      "cid:3291"
     ],
     [
      "Fenobarbital",
      "cid:4763"
     ],
     [
      "Lakozamid",
      "cid:219078"
     ],
     [
      "Karbidopa",
      "cid:34359"
     ],
     [
      "Benserazid",
      "cid:2327"
     ],
     [
      "Pramipeksol",
      "cid:119570"
     ],
     [
      "Ropinirol",
      "cid:5095"
     ],
     [
      "Selegilin",
      "cid:26757"
     ],
     [
      "Rasajilin",
      "cid:3052776"
     ],
     [
      "Entakapon",
      "cid:5281081"
     ],
     [
      "Donepezil",
      "cid:3152"
     ],
     [
      "Rivastigmin",
      "cid:77991"
     ],
     [
      "Memantin",
      "cid:4054"
     ],
     [
      "Metilfenidat",
      "cid:4158"
     ],
     [
      "Atomoksetin",
      "cid:54841"
     ],
     [
      "Modifil",
      "cid:4236"
     ],
     [
      "Sumatriptan",
      "cid:5358"
     ],
     [
      "Rizatriptan",
      "cid:5078"
     ],
     [
      "Baklofen",
      "cid:2284"
     ],
     [
      "Tizanidin",
      "cid:5487"
     ],
     [
      "Siklobenzaprin",
      "cid:2895"
     ],
     [
      "Dantrolen",
      "cid:6914273"
     ],
     [
      "Vareniklin",
      "cid:5310966"
     ],
     [
      "Disülfiram",
      "cid:3117"
     ],
     [
      "Akamprosat",
      "cid:71158"
     ],
     [
      "Betahistin",
      "cid:2366"
     ],
     [
      "Pirasetam",
      "cid:4843"
     ]
    ]
   },
   {
    "title": "Anestezikler",
    "items": [
     [
      "Propofol",
      "cid:4943"
     ],
     [
      "Ketamin",
      "cid:3821"
     ],
     [
      "Pentotal",
      "cid:3000715"
     ],
     [
      "Etomidat",
      "cid:667484"
     ],
     [
      "Sevofluran",
      "cid:5206"
     ],
     [
      "İzofluran",
      "cid:3763"
     ],
     [
      "Desfluran",
      "cid:42113"
     ],
     [
      "Diazot monoksit (Güldürücü gaz)",
      "cid:948"
     ],
     [
      "Halotan",
      "cid:3562"
     ],
     [
      "Bupivakain",
      "cid:2474"
     ],
     [
      "Ropivakain",
      "cid:175805"
     ],
     [
      "Prokain",
      "cid:4914"
     ],
     [
      "Benzokain",
      "cid:2337"
     ],
     [
      "Tetrakain",
      "cid:5411"
     ],
     [
      "Artikain",
      "cid:32170"
     ],
     [
      "Prilokain",
      "cid:4906"
     ],
     [
      "Mepivakain",
      "cid:4062"
     ],
     [
      "Süksinilkolin",
      "cid:5314"
     ],
     [
      "Rokuronyum",
      "cid:441290"
     ],
     [
      "Vekuronyum",
      "cid:39765"
     ],
     [
      "Neostigmin",
      "cid:4456"
     ],
     [
      "Piridostigmin",
      "cid:4991"
     ],
     [
      "Sugamadeks",
      "cid:6918585"
     ],
     [
      "Deksmedetomidin",
      "cid:5311068"
     ]
    ]
   },
   {
    "title": "Hormon ve endokrin ilaçları",
    "items": [
     [
      "Metimazol",
      "cid:1349907"
     ],
     [
      "Propiltiourasil",
      "cid:657298"
     ],
     [
      "Prednizon",
      "cid:5865"
     ],
     [
      "Prednisolon",
      "cid:5755"
     ],
     [
      "Metilprednizolon",
      "cid:6741"
     ],
     [
      "Deksametazon",
      "cid:5743"
     ],
     [
      "Betametazon",
      "cid:9782"
     ],
     [
      "Fludrokortizon",
      "cid:31378"
     ],
     [
      "Triamsinolon",
      "cid:31307"
     ],
     [
      "Etinilestradiol",
      "cid:5991"
     ],
     [
      "Levonorgestrel",
      "cid:13109"
     ],
     [
      "Noretisteron",
      "cid:6230"
     ],
     [
      "Medroksiprogesteron asetat",
      "cid:6279"
     ],
     [
      "Drospirenon",
      "cid:68873"
     ],
     [
      "Mifepristone",
      "cid:55245"
     ],
     [
      "Klomifen",
      "cid:1548955"
     ],
     [
      "Tamoksifen",
      "cid:2733526"
     ],
     [
      "Raloksifen",
      "cid:5035"
     ],
     [
      "Letrozol",
      "cid:3902"
     ],
     [
      "Anastrozol",
      "cid:2187"
     ],
     [
      "Eksemestan",
      "cid:60198"
     ],
     [
      "Finasterid",
      "cid:57363"
     ],
     [
      "Dutasterid",
      "cid:6918296"
     ],
     [
      "Bikalutamid",
      "cid:2375"
     ],
     [
      "Flutamid",
      "cid:3397"
     ],
     [
      "Enzalutamid",
      "cid:15951529"
     ],
     [
      "Abirateron",
      "cid:132971"
     ],
     [
      "Kabergolin",
      "cid:54746"
     ],
     [
      "Bromokriptin",
      "cid:31101"
     ],
     [
      "Testosteron undekanoat",
      "cid:65157"
     ]
    ]
   },
   {
    "title": "Kanser ilaçları",
    "items": [
     [
      "Metotreksat",
      "cid:126941"
     ],
     [
      "5-Florourasil",
      "cid:3385"
     ],
     [
      "Kapesitabin",
      "cid:60953"
     ],
     [
      "Gemsitabin",
      "cid:60750"
     ],
     [
      "Sitarabin",
      "cid:6253"
     ],
     [
      "Fludarabin",
      "cid:657237"
     ],
     [
      "Merkaptopurin",
      "cid:667490"
     ],
     [
      "Tioguanin",
      "cid:2723601"
     ],
     [
      "Hidroksiüre",
      "cid:3657"
     ],
     [
      "Siklofosfamid",
      "cid:2907"
     ],
     [
      "İfosfamid",
      "cid:3690"
     ],
     [
      "Klorambusil",
      "cid:2708"
     ],
     [
      "Melfelan",
      "cid:460612"
     ],
     [
      "Busulfan",
      "cid:2478"
     ],
     [
      "Karmustin",
      "cid:2578"
     ],
     [
      "Temodal",
      "cid:5394"
     ],
     [
      "Dakarbazin",
      "cid:135398738"
     ],
     [
      "Sisplatin",
      "cid:5702198"
     ],
     [
      "Karboplatin",
      "cid:426756"
     ],
     [
      "Oksaliplatin",
      "cid:9887053"
     ],
     [
      "Doksorubisin",
      "cid:31703"
     ],
     [
      "Daunorubisin",
      "cid:30323"
     ],
     [
      "Epirubisin",
      "cid:41867"
     ],
     [
      "Mitomisin C",
      "cid:5746"
     ],
     [
      "Etoposid",
      "cid:36462"
     ],
     [
      "İrinotekan",
      "cid:60838"
     ],
     [
      "Topotekan",
      "cid:60700"
     ],
     [
      "Dosetaksel",
      "cid:148124"
     ],
     [
      "İmatinib",
      "cid:5291"
     ],
     [
      "Gefitinib",
      "cid:123631"
     ],
     [
      "Erlotinib",
      "cid:176870"
     ],
     [
      "Lapatinib",
      "cid:208908"
     ],
     [
      "Sorafenib",
      "cid:216239"
     ],
     [
      "Sunitinib",
      "cid:5329102"
     ],
     [
      "Dasatinib",
      "cid:3062316"
     ],
     [
      "Nilotinib",
      "cid:644241"
     ],
     [
      "İbrutinib",
      "cid:24821094"
     ],
     [
      "Palbociclib",
      "cid:5330286"
     ],
     [
      "Osimertinib",
      "cid:71496458"
     ],
     [
      "Vemurafenib",
      "cid:42611257"
     ],
     [
      "Olaparib",
      "cid:23725625"
     ],
     [
      "Bortezomib",
      "cid:387447"
     ],
     [
      "Lenalidomid",
      "cid:216326"
     ],
     [
      "Venetoklaks",
      "cid:49846579"
     ]
    ]
   },
   {
    "title": "Bağışıklık sistemi ilaçları",
    "items": [
     [
      "Siklosporin",
      "cid:5284373"
     ],
     [
      "Takrolimus",
      "cid:445643"
     ],
     [
      "Sirolimus",
      "cid:5284616"
     ],
     [
      "Mikofenolik asit",
      "cid:446541"
     ],
     [
      "Azatioprin",
      "cid:2265"
     ],
     [
      "Leflunomid",
      "cid:3899"
     ],
     [
      "Tofasitinib",
      "cid:9926791"
     ],
     [
      "Barisitinib",
      "cid:44205240"
     ],
     [
      "Fingolimod",
      "cid:107970"
     ],
     [
      "Teriflunomid",
      "cid:54684141"
     ]
    ]
   },
   {
    "title": "Diğer ilaçlar",
    "items": [
     [
      "İzotretinoin",
      "cid:5282379"
     ],
     [
      "Flumazenil",
      "cid:3373"
     ],
     [
      "Deferoksamin",
      "cid:2973"
     ],
     [
      "Penisilamin",
      "cid:5852"
     ],
     [
      "Dimerkaprol",
      "cid:3080"
     ],
     [
      "EDTA",
      "cid:6049"
     ],
     [
      "Pralidoksim",
      "cid:135398747"
     ],
     [
      "İoheksol",
      "cid:3730",
      "Kontrast madde"
     ],
     [
      "Kafein sitrat",
      "cid:6241"
     ],
     [
      "Glikopironyum",
      "cid:3494"
     ]
    ]
   }
  ]
 },
 {
  "id": "makro",
  "title": "Makromoleküller (PDB)",
  "groups": [
   {
    "title": "Enzimler",
    "items": [
     [
      "T4 lizozimi",
      "pdb:2LZM",
      "Bakteriyofaj enzimi"
     ],
     [
      "Tripsin (tripsinojen çalışması)",
      "pdb:2PTN",
      "Serin proteaz"
     ],
     [
      "α-Kimotripsin",
      "pdb:5CHA",
      "Serin proteaz"
     ],
     [
      "Ribonükleaz A",
      "pdb:7RSA",
      "RNA yıkımı"
     ],
     [
      "Barnaz",
      "pdb:1A2P",
      "Bakteri ribonükleazı"
     ],
     [
      "Triozfosfat izomeraz",
      "pdb:7TIM",
      "Mükemmel enzim, TIM varili"
     ],
     [
      "Adenilat kinaz",
      "pdb:4AKE",
      "Açık konformasyon"
     ],
     [
      "Adenilat kinaz (inhibitörlü)",
      "pdb:1AKE",
      "Kapalı konformasyon"
     ],
     [
      "Fosfogliserat kinaz",
      "pdb:3PGK",
      "Glikoliz"
     ],
     [
      "Fosfofruktokinaz",
      "pdb:4PFK",
      "Glikolizin kontrol noktası"
     ],
     [
      "Pirüvat kinaz",
      "pdb:1A49",
      "Glikoliz"
     ],
     [
      "Laktat dehidrojenaz",
      "pdb:6LDH",
      "Fermantasyon"
     ],
     [
      "Malat dehidrojenaz",
      "pdb:4MDH",
      "Krebs döngüsü"
     ],
     [
      "Sitrat sentaz",
      "pdb:1CTS",
      "Krebs döngüsü"
     ],
     [
      "RuBisCO",
      "pdb:8RUC",
      "Karbon fiksasyonu"
     ],
     [
      "Glutatyon redüktaz",
      "pdb:3GRS"
     ],
     [
      "Süperoksit dismutaz",
      "pdb:2SOD",
      "Cu,Zn enzimi"
     ],
     [
      "Katalaz",
      "pdb:7CAT",
      "H₂O₂ yıkımı"
     ],
     [
      "β-Laktamaz TEM-1",
      "pdb:1BTL",
      "Antibiyotik direnci"
     ],
     [
      "Asetilkolinesteraz",
      "pdb:1EA5",
      "Sinir iletimi"
     ],
     [
      "Dihidrofolat redüktaz + metotreksat",
      "pdb:4DFR"
     ],
     [
      "Protein kinaz A + ATP",
      "pdb:1ATP"
     ],
     [
      "Siklin A–CDK2",
      "pdb:1FIN",
      "Hücre döngüsü"
     ],
     [
      "Trombin",
      "pdb:1PPB",
      "Kan pıhtılaşması"
     ],
     [
      "ATP sentaz F1",
      "pdb:1BMF",
      "Moleküler motor"
     ],
     [
      "cAMP bağımlı protein kinaz",
      "pdb:2CPK"
     ]
    ]
   },
   {
    "title": "İlaç hedefleri ve kompleksler",
    "items": [
     [
      "Abl kinaz + imatinib",
      "pdb:1IEP",
      "Lösemi ilacı"
     ],
     [
      "EGFR kinaz + erlotinib",
      "pdb:1M17",
      "Kanser ilacı"
     ],
     [
      "HMG-KoA redüktaz + atorvastatin",
      "pdb:1HWK",
      "Kolesterol ilacı"
     ],
     [
      "COX-2 + indometazin",
      "pdb:4COX",
      "Ağrı kesici hedefi"
     ],
     [
      "COX-1 + ibuprofen",
      "pdb:1EQG"
     ],
     [
      "HIV-1 proteaz + ritonavir",
      "pdb:1HXW"
     ],
     [
      "HIV-1 ters transkriptaz",
      "pdb:1RTD"
     ],
     [
      "SARS-CoV-2 ana proteaz",
      "pdb:6LU7",
      "COVID-19 ilaç hedefi"
     ],
     [
      "SARS-CoV-2 RNA polimeraz + remdesivir",
      "pdb:7BV2"
     ],
     [
      "DNA giraz + klorobiyosin",
      "pdb:1KZN",
      "Antibiyotik hedefi"
     ],
     [
      "FKBP12 + rapamisin",
      "pdb:1FKB"
     ],
     [
      "Östrojen reseptörü + 4-hidroksitamoksifen",
      "pdb:3ERT",
      "Meme kanseri"
     ],
     [
      "Östrojen reseptörü + östradiol",
      "pdb:1A52"
     ],
     [
      "PPAR-γ + rosiglitazon",
      "pdb:2PRG",
      "Diyabet"
     ],
     [
      "D vitamini reseptörü + kalsitriol",
      "pdb:1DB1"
     ],
     [
      "Progesteron reseptörü",
      "pdb:1A28"
     ],
     [
      "β2-adrenerjik reseptör",
      "pdb:2RH1",
      "G proteinine bağlı reseptör"
     ]
    ]
   },
   {
    "title": "Taşıma, depolama ve sinyal proteinleri",
    "items": [
     [
      "Oksihemoglobin",
      "pdb:1GZX"
     ],
     [
      "Miyoglobin (yüksek çözünürlük)",
      "pdb:1A6M"
     ],
     [
      "İnsan serum albümini",
      "pdb:1AO6",
      "Kandaki taşıyıcı"
     ],
     [
      "Retinol bağlayan protein",
      "pdb:1RBP"
     ],
     [
      "Kalmodulin",
      "pdb:3CLN",
      "Ca²⁺ algılayıcı"
     ],
     [
      "Glukagon",
      "pdb:1GCN",
      "Peptit hormon"
     ],
     [
      "İnsülin heksameri",
      "pdb:1ZNI"
     ],
     [
      "Büyüme hormonu–reseptör kompleksi",
      "pdb:3HHR"
     ],
     [
      "Rodopsin",
      "pdb:1F88",
      "Görme reseptörü"
     ],
     [
      "Bakteriyorodopsin",
      "pdb:1C3W",
      "Işıkla çalışan pompa"
     ]
    ]
   },
   {
    "title": "Yapısal ve motor proteinler",
    "items": [
     [
      "Kolajen üçlü sarmalı",
      "pdb:1BKV"
     ],
     [
      "Aktin–DNaz I",
      "pdb:1ATN"
     ],
     [
      "Tubulin",
      "pdb:1TUB",
      "Mikrotübül birimi"
     ],
     [
      "Tubulin + taksol",
      "pdb:1JFF"
     ],
     [
      "Miyozin başı",
      "pdb:2MYS",
      "Kas kasılması"
     ],
     [
      "Kinezin",
      "pdb:1BG2",
      "Moleküler motor"
     ],
     [
      "Fibronektin tip III modülü",
      "pdb:1FNA"
     ],
     [
      "Tenasin FN3 alanı",
      "pdb:1TEN"
     ]
    ]
   },
   {
    "title": "Zar proteinleri ve kanallar",
    "items": [
     [
      "KcsA potasyum kanalı (yüksek çözünürlük)",
      "pdb:1K4C"
     ],
     [
      "Kv1.2 voltaj kapılı K⁺ kanalı",
      "pdb:2A79"
     ],
     [
      "Akuaporin-1 (elektron kristalografisi)",
      "pdb:1FQY"
     ],
     [
      "Fotosentetik tepkime merkezi",
      "pdb:1PRC"
     ],
     [
      "Sitokrom c oksidaz",
      "pdb:1OCC",
      "Solunum zinciri"
     ],
     [
      "MscS mekanik duyarlı kanal",
      "pdb:2OAU"
     ]
    ]
   },
   {
    "title": "Gen düzenleme: protein–DNA kompleksleri",
    "items": [
     [
      "p53 tümör baskılayıcı + DNA",
      "pdb:1TUP"
     ],
     [
      "MDM2 + p53 peptidi",
      "pdb:1YCR"
     ],
     [
      "Zif268 çinko parmak + DNA",
      "pdb:1ZAA"
     ],
     [
      "Lambda baskılayıcı + operatör DNA",
      "pdb:1LMB"
     ],
     [
      "trp baskılayıcı + operatör DNA",
      "pdb:1TRO"
     ],
     [
      "CAP + DNA",
      "pdb:1CGP",
      "Gen aktivatörü"
     ],
     [
      "GCN4 bZIP + DNA",
      "pdb:1YSA"
     ],
     [
      "GCN4 lösin fermuarı",
      "pdb:2ZTA"
     ],
     [
      "GAL4 + DNA",
      "pdb:1D66"
     ],
     [
      "Taq DNA polimeraz",
      "pdb:1TAQ",
      "PCR enzimi"
     ],
     [
      "Klentaq polimeraz + DNA",
      "pdb:3KTQ"
     ],
     [
      "T7 RNA polimeraz uzama kompleksi",
      "pdb:1MSW"
     ],
     [
      "Nükleozom çekirdek parçacığı",
      "pdb:1AOI"
     ]
    ]
   },
   {
    "title": "Bağışıklık ve virüs proteinleri",
    "items": [
     [
      "İnsan IgG1 antikoru",
      "pdb:1HZH"
     ],
     [
      "HLA-B27",
      "pdb:1HSA",
      "Antijen sunumu"
     ],
     [
      "T hücre reseptörü–MHC kompleksi",
      "pdb:1AO7"
     ],
     [
      "İnfluenza hemaglutinini",
      "pdb:4HMG"
     ],
     [
      "İnfluenza nöraminidazı N1",
      "pdb:2HTY"
     ],
     [
      "HIV gp41 çekirdeği",
      "pdb:1AIK",
      "Zar füzyonu"
     ],
     [
      "SARS-CoV-2 RBD + ACE2",
      "pdb:6M0J",
      "Hücreye giriş"
     ],
     [
      "Poliovirüs kapsidi",
      "pdb:2PLV"
     ],
     [
      "Uydu panikum mozaik virüsü kapsidi",
      "pdb:1STM"
     ],
     [
      "Bet v 1",
      "pdb:1BV1",
      "Huş poleni alerjeni"
     ]
    ]
   },
   {
    "title": "Küçük ve model proteinler",
    "items": [
     [
      "Trp-kafes",
      "pdb:1L2Y",
      "En küçük katlanan protein"
     ],
     [
      "Villin başlık parçası",
      "pdb:1VII"
     ],
     [
      "Engrailed homeodomeni",
      "pdb:1ENH"
     ],
     [
      "Protein G B1 alanı",
      "pdb:2GB1"
     ],
     [
      "SH3 alanı",
      "pdb:1SHG"
     ],
     [
      "BPTI",
      "pdb:4PTI",
      "Tripsin inhibitörü"
     ],
     [
      "Tripsin–BPTI kompleksi",
      "pdb:2PTC"
     ],
     [
      "Barnaz–barstar kompleksi",
      "pdb:1BRS"
     ],
     [
      "Kimotripsin inhibitörü 2",
      "pdb:2CI2"
     ],
     [
      "Top7",
      "pdb:1QYS",
      "Tasarlanmış protein"
     ],
     [
      "Yeşil floresan protein (dimer)",
      "pdb:1GFL"
     ]
    ]
   },
   {
    "title": "Nükleik asitler (genişletilmiş)",
    "items": [
     [
      "Z-DNA",
      "pdb:2DCG",
      "Sola dönük çift sarmal"
     ],
     [
      "tRNA-Phe (maya)",
      "pdb:4TNA"
     ],
     [
      "Çekiç başlı ribozim",
      "pdb:1HMH"
     ],
     [
      "B-DNA dekameri",
      "pdb:1D23"
     ],
     [
      "İnsan telomer G-kuadrupleksi",
      "pdb:1KF1"
     ],
     [
      "B-DNA dodekameri (EcoRI bölgesi)",
      "pdb:3BNA"
     ],
     [
      "RNA çift sarmalı",
      "pdb:1RNA"
     ],
     [
      "L1 ligaz ribozimi",
      "pdb:2OIU"
     ]
    ]
   }
  ]
 },
 {
  "id": "organik",
  "title": "Organik Kimya",
  "groups": [
   {
    "title": "Karboksilik asitler (genişletilmiş)",
    "items": [
     [
      "Formik asit",
      "cid:284"
     ],
     [
      "Pantotenik asit",
      "cid:988"
     ],
     [
      "Glifosat",
      "cid:3496"
     ],
     [
      "Amonyum karbonat",
      "cid:517111"
     ],
     [
      "Lipoik asit",
      "cid:864"
     ],
     [
      "Perflorooktanoik asit",
      "cid:9554"
     ],
     [
      "2,4-Diklorofenoksiasetik asit",
      "cid:1486"
     ],
     [
      "Pelargonik asit",
      "cid:8158"
     ],
     [
      "Karbamik asit",
      "cid:277"
     ],
     [
      "Orotik asit",
      "cid:967"
     ],
     [
      "2,4,5-Triklorofenoksiasetik asit",
      "cid:1480"
     ],
     [
      "Foskarnet",
      "cid:3415"
     ],
     [
      "Fosinopril",
      "cid:55891"
     ],
     [
      "Potasyum format",
      "cid:2735122"
     ],
     [
      "Fluoroasetik asit",
      "cid:5237"
     ],
     [
      "Adapalen",
      "cid:60164"
     ],
     [
      "Fluvastatin",
      "cid:446155"
     ],
     [
      "Kromolin",
      "cid:2882"
     ],
     [
      "Silazapril",
      "cid:56330"
     ],
     [
      "Trandolapril",
      "cid:5484727"
     ],
     [
      "Fenoprofen",
      "cid:3342"
     ],
     [
      "Bilastin",
      "cid:185460"
     ],
     [
      "Ekgonin",
      "cid:91460"
     ],
     [
      "Pikloram",
      "cid:15965"
     ],
     [
      "Etakrinik asit",
      "cid:3278"
     ],
     [
      "İzonikotinik asit",
      "cid:5922"
     ],
     [
      "Vigabatrin",
      "cid:5665"
     ],
     [
      "Serivastatin",
      "cid:446156"
     ],
     [
      "Tiagabin",
      "cid:60648"
     ],
     [
      "Amineptin",
      "cid:34870"
     ],
     [
      "Prop-2-inoik asit",
      "cid:10110"
     ],
     [
      "İndolebutirik asit",
      "cid:8617"
     ],
     [
      "Olopatadin",
      "cid:5284599"
     ],
     [
      "Ectoin",
      "cid:126041"
     ],
     [
      "Potasyum hidrojen ftalat",
      "cid:21225612"
     ],
     [
      "Asparagusik asit",
      "cid:16682"
     ],
     [
      "Benzoilekgonin",
      "cid:448223"
     ],
     [
      "Deksibuprofen",
      "cid:39912"
     ],
     [
      "İmidapril",
      "cid:5464343"
     ],
     [
      "3,4,5-Trimetoksibenzoik asit",
      "cid:8357"
     ],
     [
      "Kloroformik asit",
      "cid:164602"
     ],
     [
      "DL-Pipekolik asit",
      "cid:849"
     ],
     [
      "Urokanik asit",
      "cid:1178"
     ],
     [
      "Tris(2-karboksietil)fosfin",
      "cid:119411"
     ],
     [
      "Klopiralid",
      "cid:15553"
     ],
     [
      "İmazapir",
      "cid:54738"
     ],
     [
      "Monensin",
      "cid:441145"
     ],
     [
      "Diaserein",
      "cid:26248"
     ],
     [
      "Arekaidin",
      "cid:10355"
     ],
     [
      "Diklorprop",
      "cid:8427"
     ],
     [
      "(rak)-Mekoprop",
      "cid:7153"
     ],
     [
      "Eltrombopag",
      "cid:135449332"
     ],
     [
      "Okadaik asit",
      "cid:446512"
     ],
     [
      "Triklopir",
      "cid:41428"
     ],
     [
      "(±)-Tropik asit",
      "cid:10726"
     ],
     [
      "Dihidrolipoik asit",
      "cid:421"
     ],
     [
      "Erdostein",
      "cid:65632"
     ],
     [
      "Pimarik asit",
      "cid:220338"
     ],
     [
      "Siyanoasetik asit",
      "cid:9740"
     ],
     [
      "Elenolik asit",
      "cid:169607"
     ],
     [
      "4-Klorofenoksiasetik asit",
      "cid:26229"
     ],
     [
      "trans-(+)-Krisantemik asit",
      "cid:16747"
     ],
     [
      "Perfluorobutanoik asit",
      "cid:9777"
     ],
     [
      "Enoksolon",
      "cid:10114"
     ],
     [
      "3-(4-Okso-4,5-dihidro-1H-imidazol-5-il)propanoik asit",
      "cid:128"
     ],
     [
      "3-(Trimetilsilil)propionik asit",
      "cid:79764"
     ],
     [
      "İminodiasetik asit",
      "cid:8897"
     ],
     [
      "Ranelik asit",
      "cid:3052774"
     ],
     [
      "α-Siyano-4-hidroksisinamik asit",
      "cid:5328791"
     ],
     [
      "Asipimoks",
      "cid:5310993"
     ],
     [
      "Muramik asit",
      "cid:441038"
     ],
     [
      "Flomoksef",
      "cid:65864"
     ],
     [
      "3-Hidroksipikolinik asit",
      "cid:13401"
     ],
     [
      "2-Kloropropionik asit",
      "cid:11734"
     ],
     [
      "2,4-DB",
      "cid:1489"
     ],
     [
      "Troloks",
      "cid:40634"
     ],
     [
      "Salinomisin",
      "cid:72370"
     ],
     [
      "MCPB",
      "cid:7207"
     ],
     [
      "Fenilglioksilik asit",
      "cid:11915"
     ],
     [
      "Alklofenak",
      "cid:30951"
     ],
     [
      "1-Pirolin-5-karboksilik asit",
      "cid:1196"
     ],
     [
      "Fenoprop",
      "cid:7158"
     ],
     [
      "Latamoksef",
      "cid:47499"
     ],
     [
      "Perfluorononanoik asit",
      "cid:67821"
     ],
     [
      "Metalenestril",
      "cid:10599"
     ],
     [
      "EDDS",
      "cid:123395"
     ],
     [
      "Pulvinik asit",
      "cid:3035166"
     ],
     [
      "Maslinik asit",
      "cid:73659"
     ],
     [
      "Benzokinonetetrakarboksilik asit",
      "cid:350050"
     ],
     [
      "Aleglitazar",
      "cid:10274777"
     ],
     [
      "Prulifloksasin",
      "cid:65947"
     ],
     [
      "3-Merkaptopiruvik asit",
      "cid:98"
     ],
     [
      "4-(4-metilfenil)-4-Oksobutanoik asit",
      "cid:244162"
     ],
     [
      "Aminopiralid",
      "cid:213012"
     ],
     [
      "3-Guanidinopropionik asit",
      "cid:67701"
     ],
     [
      "Rentiapril",
      "cid:71244"
     ],
     [
      "Gabazin",
      "cid:107895"
     ],
     [
      "Amleksanoks",
      "cid:2161"
     ],
     [
      "İzonipekotik asit",
      "cid:3773"
     ],
     [
      "Lesinurad",
      "cid:53465279"
     ],
     [
      "Aminohipurik asit",
      "cid:2148"
     ],
     [
      "Benoksaprofen",
      "cid:39941"
     ],
     [
      "Gabakulin",
      "cid:3445"
     ],
     [
      "Narasin",
      "cid:65452"
     ],
     [
      "Siklopropanekarboksilik asit",
      "cid:15655"
     ],
     [
      "(RS)-5-Difosfomevalonat",
      "cid:516"
     ],
     [
      "Pidotimod",
      "cid:65944"
     ],
     [
      "Asetoksolon",
      "cid:94320"
     ],
     [
      "BAPTA",
      "cid:104751"
     ],
     [
      "Karvonik asit",
      "cid:71308172"
     ]
    ]
   },
   {
    "title": "Çözücüler",
    "items": [
     [
      "Kloroform",
      "cid:6212"
     ],
     [
      "İzopropil alkol",
      "cid:3776"
     ],
     [
      "2-Bromopropan",
      "cid:6358"
     ],
     [
      "1,2-Heksanediol",
      "cid:94335"
     ],
     [
      "1,3-Dimetilimidazolyum nitrat",
      "cid:86109826"
     ]
    ]
   },
   {
    "title": "Boyalar ve pigmentler",
    "items": [
     [
      "Titanyum dioksit",
      "cid:26042"
     ],
     [
      "Prusya mavisi",
      "cid:2724251"
     ],
     [
      "Ultramarine",
      "cid:71587188"
     ],
     [
      "Carmine",
      "cid:14950"
     ],
     [
      "Potasyum dikromat",
      "cid:24502"
     ],
     [
      "Potasyum tiyosiyanat",
      "cid:516872"
     ],
     [
      "Paris yeşili",
      "cid:22833492"
     ],
     [
      "Hematoksilin",
      "cid:442514"
     ],
     [
      "Gün batımı sarısı",
      "cid:17730"
     ],
     [
      "İndigo karmin",
      "cid:5284351"
     ],
     [
      "Safranin",
      "cid:2723800"
     ],
     [
      "Kurşun(II) kromat",
      "cid:24460"
     ],
     [
      "Betanin",
      "cid:441603"
     ],
     [
      "Ponso 4R",
      "cid:17466"
     ],
     [
      "Metil sarısı",
      "cid:6053"
     ],
     [
      "Metil menekşesi",
      "cid:2724052"
     ],
     [
      "Timolftalein",
      "cid:31316"
     ],
     [
      "Amarant",
      "cid:13506"
     ],
     [
      "Delfinidin",
      "cid:68245"
     ],
     [
      "α Karoten (stereokemistri spesified)",
      "cid:6419725"
     ],
     [
      "Eriokrom blak T",
      "cid:3840651"
     ],
     [
      "Metil kırmızısı",
      "cid:10303"
     ],
     [
      "Bromfenol mavisi",
      "cid:8272"
     ],
     [
      "Fenol kırmızısı",
      "cid:4766"
     ],
     [
      "Bakır(II) arsenit",
      "cid:25130"
     ],
     [
      "Auramin O",
      "cid:17170"
     ],
     [
      "Briliant green",
      "cid:12449"
     ],
     [
      "Amonyum heptamolibdat",
      "cid:25488"
     ],
     [
      "Nötral kırmızı",
      "cid:11105"
     ],
     [
      "Kobaltik potasyum nitrit",
      "cid:25022080"
     ],
     [
      "Uranil Asetat",
      "cid:114927"
     ],
     [
      "Flavoksantin",
      "cid:5281238"
     ],
     [
      "Rodoksantin",
      "cid:5281251"
     ],
     [
      "Günbatımı sarısı FCF",
      "cid:16015"
     ],
     [
      "Sudan III",
      "cid:62331"
     ],
     [
      "Toluidin blue",
      "cid:7083"
     ],
     [
      "(Ftalosiyaninato)bakır",
      "cid:8978"
     ],
     [
      "15-cis-Fitoen",
      "cid:9963391"
     ],
     [
      "Sinkuasia red",
      "cid:13976"
     ],
     [
      "Rubiksantin",
      "cid:5281252"
     ],
     [
      "Piranin",
      "cid:61388"
     ],
     [
      "Anilin sarısı",
      "cid:6051"
     ],
     [
      "Pararosanilin",
      "cid:11293"
     ],
     [
      "Brazilin",
      "cid:73384"
     ],
     [
      "Prodigiosin",
      "cid:135455579"
     ],
     [
      "D-Lusiferin",
      "cid:92934"
     ],
     [
      "Solvent ielov 14",
      "cid:5858445"
     ],
     [
      "(+)-δ-Karoten",
      "cid:5281230"
     ],
     [
      "γ-Karoten",
      "cid:5280791"
     ],
     [
      "Torulen",
      "cid:5281253"
     ],
     [
      "Oil Red O",
      "cid:2724054"
     ],
     [
      "Skarlet red",
      "cid:62330"
     ],
     [
      "Al-trans-zeta-karoten",
      "cid:5280788"
     ],
     [
      "Nörosporen",
      "cid:5280789"
     ],
     [
      "Asit orang 7",
      "cid:101667999"
     ],
     [
      "Evans blue",
      "cid:9409"
     ],
     [
      "Metanil ielov",
      "cid:3935589"
     ],
     [
      "(15Z)-Fitofluen",
      "cid:6857557"
     ],
     [
      "Amido blak 10B",
      "cid:131664287"
     ],
     [
      "Alsian blue",
      "cid:3084579"
     ],
     [
      "Solvent blak 3",
      "cid:61336"
     ],
     [
      "Diadinoksantin",
      "cid:6449888"
     ],
     [
      "ε-Karoten",
      "cid:446439"
     ],
     [
      "Vargulin",
      "cid:135471596"
     ],
     [
      "İndosiyanin green",
      "cid:19190"
     ],
     [
      "İndirubin",
      "cid:5359405"
     ],
     [
      "Sulfobromoftalein",
      "cid:5345"
     ],
     [
      "DL-Sepiapterin",
      "cid:135433595"
     ],
     [
      "Diatoksantin",
      "cid:6440986"
     ],
     [
      "İzorenieraten",
      "cid:9984420"
     ],
     [
      "Rutenyum red",
      "cid:16218584"
     ],
     [
      "Karbol fuksin",
      "cid:5748567"
     ],
     [
      "İndikaksantin",
      "cid:6096870"
     ],
     [
      "Sitonemin",
      "cid:135473381"
     ],
     [
      "Bisbenzimit etoksid",
      "cid:1464"
     ],
     [
      "Sulforodamin 101",
      "cid:122180"
     ],
     [
      "Direkt blue 1",
      "cid:5359775"
     ],
     [
      "Galosiyanin",
      "cid:73801"
     ],
     [
      "Kapsorubin",
      "cid:5281229"
     ],
     [
      "Reaktiv blue 19",
      "cid:17409"
     ]
    ]
   },
   {
    "title": "Antioksidanlar",
    "items": [
     [
      "Sodyum hidrojen sülfit",
      "cid:656672"
     ],
     [
      "Selenik asit",
      "cid:1089"
     ],
     [
      "Kromus klorür",
      "cid:24871"
     ],
     [
      "Butilated hidroksianizol",
      "cid:24667"
     ],
     [
      "Butilated hidroksitoluen",
      "cid:31404"
     ],
     [
      "Zonisamid",
      "cid:5734"
     ],
     [
      "Eritorbik asit",
      "cid:54675810"
     ],
     [
      "Propil galat",
      "cid:4947"
     ],
     [
      "Nitroksil",
      "cid:945"
     ],
     [
      "Usnik asit",
      "cid:24211"
     ],
     [
      "Oktil galat",
      "cid:61253"
     ],
     [
      "Morin",
      "cid:5281670"
     ],
     [
      "Kalsiyum askorbat",
      "cid:16211195"
     ],
     [
      "tert-Butilhidrokinon",
      "cid:16043"
     ],
     [
      "Etoksikin",
      "cid:3293"
     ],
     [
      "TEMPO",
      "cid:2724126"
     ],
     [
      "Askorbil palmitat",
      "cid:54680660"
     ],
     [
      "Hipotaurin",
      "cid:107812"
     ],
     [
      "Dimetilsulfoniopropionat",
      "cid:23736"
     ],
     [
      "Teaflavin",
      "cid:114777"
     ],
     [
      "Dodesil galat",
      "cid:14425"
     ],
     [
      "İdebenon",
      "cid:3686"
     ],
     [
      "Mekinol",
      "cid:9015"
     ],
     [
      "1-Fenil-3-pirazolidinon",
      "cid:7090"
     ],
     [
      "Aposinin",
      "cid:2214"
     ],
     [
      "Baikalein",
      "cid:5281605"
     ],
     [
      "Eskuletin",
      "cid:5281416"
     ],
     [
      "Verbaskozit",
      "cid:5281800"
     ],
     [
      "Giroforik asit",
      "cid:135728"
     ],
     [
      "Nobiletin",
      "cid:72344"
     ],
     [
      "Rebamipid",
      "cid:5042"
     ],
     [
      "4-tert-Butilkatekol",
      "cid:7381"
     ],
     [
      "4-Hidroksi-TEMPO",
      "cid:137994"
     ],
     [
      "β-Tokoferol",
      "cid:6857447"
     ],
     [
      "Ebselen",
      "cid:3194"
     ],
     [
      "Probukol",
      "cid:4912"
     ],
     [
      "4-Metilkatekol",
      "cid:9958"
     ],
     [
      "Butilated ksilenol",
      "cid:15884"
     ],
     [
      "Pikamilon",
      "cid:60608"
     ],
     [
      "Purpurogalin",
      "cid:5281571"
     ],
     [
      "Retinil palmitat",
      "cid:5280531"
     ],
     [
      "Busilamin",
      "cid:656604"
     ],
     [
      "Violurik asit",
      "cid:66599"
     ],
     [
      "α-Tokotrienol",
      "cid:5282347"
     ],
     [
      "Epikatekin galat",
      "cid:107905"
     ],
     [
      "Masoprokol",
      "cid:71398"
     ],
     [
      "Tetradesiltiyoasetik asit",
      "cid:114924"
     ],
     [
      "Pirolidin ditiyokarbamat",
      "cid:65351"
     ],
     [
      "Tirilazad",
      "cid:104903"
     ],
     [
      "Dialil sülfür",
      "cid:11617"
     ]
    ]
   }
  ]
 },
 {
  "id": "biyokimya",
  "title": "Biyokimya",
  "groups": [
   {
    "title": "Steroitler (genişletilmiş)",
    "items": [
     [
      "Sterol",
      "cid:1107"
     ],
     [
      "Nandrolon",
      "cid:9904"
     ],
     [
      "Androsteron",
      "cid:5879"
     ],
     [
      "Metandrostenolon",
      "cid:6300"
     ],
     [
      "Danazol",
      "cid:28417"
     ],
     [
      "Metiltestosteron",
      "cid:6010"
     ],
     [
      "Steran",
      "cid:1108"
     ],
     [
      "Desogestrel",
      "cid:40973"
     ],
     [
      "Etonogestrel",
      "cid:6917715"
     ],
     [
      "Boldenon",
      "cid:13308"
     ],
     [
      "Azadirachtin",
      "cid:5281303"
     ],
     [
      "17α-Hidroksiprogesteron",
      "cid:6238"
     ],
     [
      "Trenbolon",
      "cid:25015"
     ],
     [
      "Takalsitol",
      "cid:5283734"
     ],
     [
      "Alfakalsidol",
      "cid:5282181"
     ],
     [
      "Fluoksimesteron",
      "cid:6446"
     ],
     [
      "Androstan",
      "cid:6857536"
     ],
     [
      "Dienogest",
      "cid:68861"
     ],
     [
      "Medroksiprogesteron",
      "cid:10631"
     ],
     [
      "Estran",
      "cid:12313694"
     ],
     [
      "Estetrol",
      "cid:27125"
     ],
     [
      "5α-Androst-16-en-3-on",
      "cid:6852393"
     ],
     [
      "Norgestrel",
      "cid:16051930"
     ],
     [
      "Parikalsitol",
      "cid:5281104"
     ],
     [
      "Megestrol",
      "cid:19090"
     ],
     [
      "Klostebol",
      "cid:68947"
     ],
     [
      "Pregnan",
      "cid:6857422"
     ],
     [
      "Dihidrotakisterol",
      "cid:5311071"
     ],
     [
      "Deoksikortikosteron",
      "cid:6166"
     ],
     [
      "Klaskoteron",
      "cid:11750009"
     ],
     [
      "Lumisterol",
      "cid:6436872"
     ],
     [
      "Metenolon",
      "cid:3037705"
     ],
     [
      "Androstenediol",
      "cid:10634"
     ],
     [
      "5α/β-Kolestan",
      "cid:6857534"
     ],
     [
      "Estradiol valerat",
      "cid:13791"
     ],
     [
      "Epitestosteron",
      "cid:10204"
     ],
     [
      "Dehidroepiandrosteron sülfat",
      "cid:12594"
     ],
     [
      "5-α-Kolest-7-en-3β-ol",
      "cid:65728"
     ],
     [
      "Ganaksolon",
      "cid:6918305"
     ],
     [
      "11-Ketotestosteron",
      "cid:5282365"
     ]
    ]
   },
   {
    "title": "Yağ asitleri (genişletilmiş)",
    "items": [
     [
      "Tartarik asit",
      "cid:875"
     ],
     [
      "Malik asit",
      "cid:525"
     ],
     [
      "D-Glukuronik asit",
      "cid:65041"
     ],
     [
      "Azelaik asit",
      "cid:2266"
     ],
     [
      "(R)-Mevalonik asit",
      "cid:439230"
     ],
     [
      "Heptanoik asit",
      "cid:8094"
     ],
     [
      "Eikosapentenoik asit",
      "cid:446284"
     ],
     [
      "Dikloroasetik asit",
      "cid:6597"
     ],
     [
      "(EZ)-Akonitik asit",
      "cid:309"
     ],
     [
      "Sebasik asit",
      "cid:5192"
     ],
     [
      "D-Galakturonik asit",
      "cid:84740"
     ],
     [
      "(Z)-2,3-Dimetilakrilik asit",
      "cid:643915"
     ],
     [
      "Tianeptin",
      "cid:68870"
     ],
     [
      "Pivalik asit",
      "cid:6417"
     ],
     [
      "Margarik asit",
      "cid:10465"
     ],
     [
      "İzovalerik asit",
      "cid:10430"
     ],
     [
      "Undekanoik asit",
      "cid:8180"
     ],
     [
      "Serotik asit",
      "cid:10469"
     ],
     [
      "Montanik asit",
      "cid:10470"
     ],
     [
      "Bromoasetik asit",
      "cid:6227"
     ],
     [
      "Pentadekanoik asit",
      "cid:13849"
     ],
     [
      "(E)-2,3-Dimetilakrilik asit",
      "cid:125468"
     ],
     [
      "Aminokaproik asit",
      "cid:564"
     ],
     [
      "Tridekanoik asit",
      "cid:12530"
     ],
     [
      "Undesilenik asit",
      "cid:5634"
     ],
     [
      "Melisik asit",
      "cid:10471"
     ],
     [
      "Moroktik asit",
      "cid:5312508"
     ],
     [
      "Nonadekanoik asit",
      "cid:12591"
     ],
     [
      "Glukarik asit",
      "cid:33037"
     ],
     [
      "İtakonik asit",
      "cid:811"
     ],
     [
      "Miristoleik asit",
      "cid:5281119"
     ],
     [
      "Galaktarik asit",
      "cid:3037582"
     ],
     [
      "Henikosanoik asit",
      "cid:16898"
     ],
     [
      "Paulinik asit",
      "cid:5312518"
     ],
     [
      "Lakseroik asit",
      "cid:19255"
     ],
     [
      "Psilik asit",
      "cid:181572"
     ],
     [
      "2-Aminoheksanoik asit",
      "cid:9475"
     ],
     [
      "β-Hidroksi β-metilbutirik asit",
      "cid:69362"
     ],
     [
      "α-Eleostearik asit",
      "cid:5281115"
     ],
     [
      "Hentriakontilik asit",
      "cid:37982"
     ]
    ]
   },
   {
    "title": "Nörotransmitterler (genişletilmiş)",
    "items": [
     [
      "Substans P",
      "cid:36511"
     ],
     [
      "Bombesin",
      "cid:16133800"
     ],
     [
      "β-Endorfin",
      "cid:16132316"
     ],
     [
      "Droksidopa",
      "cid:92974"
     ],
     [
      "Nörokinin A",
      "cid:13561815"
     ],
     [
      "Nörokinin B",
      "cid:5311312"
     ],
     [
      "Eledoisin",
      "cid:10328936"
     ],
     [
      "γ-Endorfin",
      "cid:16138008"
     ],
     [
      "Met-enkefalin",
      "cid:443363"
     ],
     [
      "Sisteinildopa (unspesified stereokemistri)",
      "cid:29719"
     ],
     [
      "α-Endorfin",
      "cid:16138308"
     ],
     [
      "Fisalemin",
      "cid:14717795"
     ],
     [
      "Oreksin A",
      "cid:44377279"
     ],
     [
      "Kasinin",
      "cid:45749"
     ],
     [
      "Proktolin",
      "cid:123786"
     ]
    ]
   },
   {
    "title": "Monosakkaritler (genişletilmiş)",
    "items": [
     [
      "Gliseraldehit",
      "cid:751"
     ],
     [
      "Piranoz",
      "cid:206"
     ],
     [
      "Eritruloz",
      "cid:162406"
     ],
     [
      "D-Manoheptuloz",
      "cid:12600"
     ],
     [
      "3-Deoksi-D-arabino-heptulosonat-7-fosfat",
      "cid:160647"
     ]
    ]
   }
  ]
 },
 {
  "id": "dogal",
  "title": "Doğal Ürünler",
  "groups": [
   {
    "title": "Alkaloitler (genişletilmiş)",
    "items": [
     [
      "Guanin",
      "cid:764"
     ],
     [
      "Amfetamin",
      "cid:3007"
     ],
     [
      "Prolin",
      "cid:614"
     ],
     [
      "İndigo boya",
      "cid:135436515"
     ],
     [
      "Kreatinin",
      "cid:26009888"
     ],
     [
      "Solanin",
      "cid:9549171"
     ],
     [
      "Tetrodotoksin",
      "cid:6324668"
     ],
     [
      "Rifampisin",
      "cid:5381226"
     ],
     [
      "FADH",
      "cid:643975"
     ],
     [
      "Sur moru",
      "cid:5491378"
     ],
     [
      "Hipoksantin",
      "cid:790"
     ],
     [
      "Skatol",
      "cid:6736"
     ],
     [
      "Desomorphine",
      "cid:5362456"
     ],
     [
      "Atrazin",
      "cid:2256"
     ],
     [
      "Nitrazepam",
      "cid:4506"
     ],
     [
      "Sikloserin",
      "cid:6234"
     ],
     [
      "Fenazon",
      "cid:2206"
     ],
     [
      "Siyanurik asit",
      "cid:7956"
     ],
     [
      "Katin",
      "cid:441457"
     ],
     [
      "İmidakloprid",
      "cid:86287518"
     ],
     [
      "Klofazimin",
      "cid:2794"
     ],
     [
      "Fipronil",
      "cid:3352"
     ],
     [
      "İndinavir",
      "cid:5362440"
     ],
     [
      "Gansiklovir",
      "cid:3454"
     ],
     [
      "Dihidrokodein",
      "cid:5284543"
     ],
     [
      "Oksimorfon",
      "cid:5284604"
     ],
     [
      "Oksikinolin",
      "cid:1923"
     ],
     [
      "Pentazosin",
      "cid:441278"
     ],
     [
      "Fenelzin",
      "cid:3675"
     ],
     [
      "Hygrine",
      "cid:440933"
     ],
     [
      "Trifluoperazin",
      "cid:5566"
     ],
     [
      "2H-İzoindol",
      "cid:3013853"
     ],
     [
      "Pirolizidin",
      "cid:12558"
     ],
     [
      "Zeatin",
      "cid:15419"
     ],
     [
      "İndoksil",
      "cid:50591"
     ],
     [
      "Sapropterin",
      "cid:44257"
     ],
     [
      "Azepin",
      "cid:6451476"
     ],
     [
      "Tropinon",
      "cid:446337"
     ],
     [
      "Orelanin",
      "cid:89579"
     ],
     [
      "Niketamit",
      "cid:5497"
     ],
     [
      "Akridin turuncusu",
      "cid:62344"
     ],
     [
      "7,8-Dihidrofolik asit",
      "cid:98792"
     ],
     [
      "İndikan",
      "cid:441564"
     ],
     [
      "İndolin",
      "cid:10328"
     ],
     [
      "(RS)-Piroglutamik asit",
      "cid:499"
     ],
     [
      "Pemolin",
      "cid:4723"
     ],
     [
      "Fenazin",
      "cid:4757"
     ],
     [
      "Takrin",
      "cid:1935"
     ],
     [
      "Timin ribozit",
      "cid:445408"
     ],
     [
      "Etilmorfin",
      "cid:5359271"
     ],
     [
      "Kinurenik asit",
      "cid:3845"
     ],
     [
      "Miglitol",
      "cid:441314"
     ],
     [
      "4-Metilimidazol",
      "cid:13195"
     ],
     [
      "4-Metilpiridin",
      "cid:7963"
     ],
     [
      "2-Piridon",
      "cid:8871"
     ],
     [
      "Deoksiuridin",
      "cid:13712"
     ],
     [
      "Nonivamit",
      "cid:2998"
     ],
     [
      "Oksedrin",
      "cid:7172"
     ],
     [
      "Oksolinik asit",
      "cid:4628"
     ],
     [
      "Sikloheksimit",
      "cid:6197"
     ],
     [
      "Azet",
      "cid:20185374"
     ],
     [
      "2-Aminopiridin",
      "cid:10439"
     ],
     [
      "Triptofol",
      "cid:10685"
     ],
     [
      "Nordazepam",
      "cid:2997"
     ],
     [
      "Kinolizidin",
      "cid:119036"
     ],
     [
      "N6-Benziladenin",
      "cid:62389"
     ],
     [
      "Muskazon",
      "cid:92925"
     ],
     [
      "5-(Hidroksimetil)sitozin",
      "cid:70751"
     ],
     [
      "Adefovir",
      "cid:60172"
     ],
     [
      "Resazurin",
      "cid:11077"
     ],
     [
      "Kinolinik asit",
      "cid:1066"
     ],
     [
      "Kinaldin",
      "cid:7060"
     ],
     [
      "Piridin-2,6-dikarboksilik asit",
      "cid:10367"
     ],
     [
      "Oksazolidin",
      "cid:536683"
     ],
     [
      "β-Pikolin",
      "cid:7970"
     ],
     [
      "Fenmetrazin",
      "cid:4762"
     ],
     [
      "Klotiyanidin",
      "cid:213027"
     ],
     [
      "Klorkinaldol",
      "cid:6301"
     ],
     [
      "(RS)-Aminoglutetimit",
      "cid:2145"
     ],
     [
      "Dalfampridin",
      "cid:1727"
     ]
    ]
   },
   {
    "title": "Flavonoitler (genişletilmiş)",
    "items": [
     [
      "Klomifen",
      "cid:2800"
     ],
     [
      "(+/-)-Benzoin",
      "cid:8400"
     ],
     [
      "Dietilstilbestrol",
      "cid:448537"
     ],
     [
      "Rotenon",
      "cid:6758"
     ],
     [
      "1,2-Difeniletan",
      "cid:7647"
     ],
     [
      "Floretin",
      "cid:4788"
     ],
     [
      "Petunidin klorür",
      "cid:73386"
     ],
     [
      "Ksantohumol",
      "cid:639665"
     ],
     [
      "Dihidrokalkon",
      "cid:64802"
     ],
     [
      "Stilben",
      "cid:11502"
     ],
     [
      "3,5-Stilbenediol",
      "cid:100754"
     ],
     [
      "Auron",
      "cid:613552"
     ],
     [
      "İzolikiritigenin",
      "cid:638278"
     ],
     [
      "Butein",
      "cid:5281222"
     ],
     [
      "Dibenzoilmetan",
      "cid:8433"
     ],
     [
      "Malvin",
      "cid:441765"
     ],
     [
      "Aspalatin",
      "cid:11282394"
     ],
     [
      "Dihidroksimetoksikalkon",
      "cid:641785"
     ],
     [
      "Deguelin",
      "cid:107935"
     ],
     [
      "Likokalkon A",
      "cid:5318998"
     ],
     [
      "Luteolinidin kation",
      "cid:441701"
     ],
     [
      "Trisetinidin",
      "cid:14496542"
     ],
     [
      "Herbasetin",
      "cid:5280544"
     ],
     [
      "trans-Astringin",
      "cid:5281712"
     ],
     [
      "Guiburtinidol",
      "cid:9878329"
     ],
     [
      "Piseatanol",
      "cid:667639"
     ],
     [
      "Robinetinidin klorür",
      "cid:16212723"
     ],
     [
      "Tefrosin",
      "cid:114909"
     ],
     [
      "DIDS",
      "cid:40600"
     ],
     [
      "Klorotrianisen",
      "cid:11289"
     ],
     [
      "Kolumnidin",
      "cid:57459464"
     ],
     [
      "Petunidin 3-O-β-D-glukozit",
      "cid:443651"
     ],
     [
      "Rapontisin",
      "cid:637213"
     ],
     [
      "Diosmetinidin",
      "cid:14842006"
     ],
     [
      "5-O-Metilmirisetin",
      "cid:5319731"
     ],
     [
      "(E)-α-Fenilsinamik asit",
      "cid:700620"
     ],
     [
      "Aurösidin",
      "cid:5281220"
     ],
     [
      "Derubon",
      "cid:5810067"
     ],
     [
      "Difutidin",
      "cid:44257194"
     ],
     [
      "Flavokavain B",
      "cid:5356121"
     ],
     [
      "Flavokavain C",
      "cid:6293081"
     ],
     [
      "Lunularik asit",
      "cid:161413"
     ],
     [
      "Okanin",
      "cid:5281294"
     ],
     [
      "Tulipanin",
      "cid:5492231"
     ],
     [
      "Dalbergikromen",
      "cid:5316291"
     ],
     [
      "Dihidroresveratrol",
      "cid:185914"
     ],
     [
      "3'-O-Metilsiyanidin 3-O-β-D-glukozit",
      "cid:443654"
     ],
     [
      "Maritimein",
      "cid:6450184"
     ],
     [
      "Hidroksiresveratrol",
      "cid:5281717"
     ],
     [
      "3,4′-Dihidroksistilben",
      "cid:54350316"
     ]
    ]
   },
   {
    "title": "Terpenoitler (genişletilmiş)",
    "items": [
     [
      "Bornan",
      "cid:92108"
     ],
     [
      "Fumagilin",
      "cid:6917655"
     ],
     [
      "Mesterolon",
      "cid:15020"
     ],
     [
      "Norelgestromin",
      "cid:62930"
     ],
     [
      "Allilestrenol",
      "cid:235905"
     ],
     [
      "Estron sülfat",
      "cid:3001028"
     ],
     [
      "Linestrenol",
      "cid:5857"
     ],
     [
      "Kinestrol",
      "cid:9046"
     ],
     [
      "Androstenol",
      "cid:101989"
     ],
     [
      "(5β)-Dihidrokortizon",
      "cid:65554"
     ],
     [
      "Epiandrosteron",
      "cid:441302"
     ],
     [
      "Ekilin",
      "cid:223368"
     ],
     [
      "Megestrol asetat",
      "cid:11683"
     ],
     [
      "Testosteron enantat",
      "cid:9416"
     ],
     [
      "18-Hidroksikortikosteron",
      "cid:11222"
     ],
     [
      "Testolakton",
      "cid:13769"
     ],
     [
      "Algeston",
      "cid:11687"
     ],
     [
      "Bolasteron",
      "cid:102146"
     ],
     [
      "Etinodiol diasetat",
      "cid:9270"
     ],
     [
      "Omaveloksolon",
      "cid:71811910"
     ],
     [
      "Testosteron sipionat",
      "cid:441404"
     ],
     [
      "Terpin hidrat",
      "cid:17141"
     ],
     [
      "Neosembren",
      "cid:5281384"
     ],
     [
      "Mestanolon",
      "cid:10633"
     ],
     [
      "4-Hidroksitestosteron",
      "cid:160615"
     ],
     [
      "Tetrahidrokortikosteron",
      "cid:65553"
     ],
     [
      "Tetrahidrokortizol",
      "cid:5864"
     ],
     [
      "5α-19-Norandrosteron",
      "cid:9548753"
     ],
     [
      "Pinan",
      "cid:10129"
     ],
     [
      "Stenbolon",
      "cid:234454"
     ],
     [
      "1-Testosteron",
      "cid:236666"
     ],
     [
      "Estradiol dipropionat",
      "cid:8225"
     ],
     [
      "Epiestriol",
      "cid:68929"
     ],
     [
      "Etiokolanedion",
      "cid:440114"
     ],
     [
      "17α-Estradiol",
      "cid:68570"
     ],
     [
      "5-β-Dihidrotestosteron",
      "cid:11302"
     ],
     [
      "Etiokolanediol",
      "cid:134494"
     ],
     [
      "5α-Androsten-3β,17β-diol",
      "cid:9922115"
     ],
     [
      "Epietiokolanolon",
      "cid:247732"
     ],
     [
      "17α-Estriol",
      "cid:256737"
     ],
     [
      "Testosteron asetat",
      "cid:92145"
     ],
     [
      "16α-Hidroksiandrostenedion",
      "cid:440574"
     ],
     [
      "21-Hidroksipregnenolon",
      "cid:247020"
     ],
     [
      "11β-Hidroksiprogesteron",
      "cid:101788"
     ],
     [
      "11-Dehidrokortikosteron",
      "cid:5311364"
     ]
    ]
   },
   {
    "title": "Karotenoitler",
    "items": [
     [
      "Violaksantin",
      "cid:448438"
     ],
     [
      "Anteraksantin",
      "cid:5281223"
     ],
     [
      "Dinoksantin",
      "cid:16061289"
     ],
     [
      "Likopan",
      "cid:162550"
     ],
     [
      "Ekinenon",
      "cid:5281236"
     ],
     [
      "Rodopin",
      "cid:5365880"
     ],
     [
      "Sitroksantin",
      "cid:5281246"
     ],
     [
      "meso-Zeaksantin",
      "cid:6442658"
     ],
     [
      "β-Zeakaroten",
      "cid:5280790"
     ],
     [
      "Zeinoksantin",
      "cid:5281234"
     ],
     [
      "Likopaokten",
      "cid:5365816"
     ],
     [
      "3'-Hidroksiekinenon",
      "cid:16061233"
     ],
     [
      "Sferoiden",
      "cid:6368932"
     ]
    ]
   },
   {
    "title": "Stilbenoitler ve antosiyanidinler",
    "items": [
     [
      "Tapinarof",
      "cid:6439522"
     ],
     [
      "Aurantinidin",
      "cid:441648"
     ],
     [
      "Peonidin(1+)",
      "cid:441773"
     ],
     [
      "Pinosilvin",
      "cid:5280457"
     ],
     [
      "Malvidin 3-O-β-D-glukozit",
      "cid:443652"
     ],
     [
      "(2R,3S,4S)-Lökosiyanidin",
      "cid:440833"
     ],
     [
      "Narsein",
      "cid:8564"
     ],
     [
      "Siyanidin 3-glukozit klorür",
      "cid:197081"
     ],
     [
      "Polidatin",
      "cid:5281718"
     ],
     [
      "Rosinidin",
      "cid:441777"
     ],
     [
      "Kombrestatin A-4",
      "cid:5351344"
     ],
     [
      "Öropinidin",
      "cid:14496547"
     ],
     [
      "6-Hidroksisiyanidin",
      "cid:441697"
     ],
     [
      "Hirsutidin",
      "cid:441694"
     ],
     [
      "Kombretastatin A-1",
      "cid:6078282"
     ],
     [
      "Rapontigenin",
      "cid:5320954"
     ],
     [
      "İzorapontigenin",
      "cid:5318650"
     ],
     [
      "Pinostilben",
      "cid:5473050"
     ],
     [
      "trans-Diptoindonesin B",
      "cid:641676"
     ],
     [
      "Delfinidin-3-O-(6-p-kumaroil)glukozit",
      "cid:15922818"
     ],
     [
      "Kombretastatin B-1",
      "cid:135716"
     ],
     [
      "Mulberozit A",
      "cid:6443484"
     ],
     [
      "8,5'-Diferulik asit",
      "cid:10385447"
     ],
     [
      "Hidrangeik asit",
      "cid:5318116"
     ],
     [
      "4-Metoksiresveratrol",
      "cid:6255462"
     ]
    ]
   }
  ]
 },
 {
  "id": "tarim",
  "title": "Tarım ve Çevre Kimyası",
  "groups": [
   {
    "title": "İnsektisitler",
    "items": [
     [
      "Borik asit",
      "cid:7628"
     ],
     [
      "Fosfin",
      "cid:24404"
     ],
     [
      "İvermektin",
      "cid:9812710"
     ],
     [
      "Permetrin",
      "cid:40326"
     ],
     [
      "Malathion",
      "cid:4004"
     ],
     [
      "Dieldrin",
      "cid:969491"
     ],
     [
      "Aldrin",
      "cid:12310947"
     ],
     [
      "Parathion",
      "cid:991"
     ],
     [
      "Benzil benzoat",
      "cid:2345"
     ],
     [
      "Diazinon",
      "cid:3017"
     ],
     [
      "Endosulfan",
      "cid:3224"
     ],
     [
      "Endrin",
      "cid:12358480"
     ],
     [
      "1,4-Diklorobenzen",
      "cid:4685"
     ],
     [
      "Karbofuran",
      "cid:2566"
     ],
     [
      "Pentaklorofenol",
      "cid:992"
     ],
     [
      "Sipermetrin",
      "cid:2912"
     ],
     [
      "Klorpirifos",
      "cid:2730"
     ],
     [
      "Klordan",
      "cid:5993"
     ],
     [
      "Heptaklor",
      "cid:3589"
     ],
     [
      "Ksanton",
      "cid:7020"
     ],
     [
      "Sulfuril florür",
      "cid:17607"
     ],
     [
      "Abamektin",
      "cid:6435890"
     ],
     [
      "Karbaril",
      "cid:6129"
     ],
     [
      "Deltametrin",
      "cid:40585"
     ],
     [
      "1,2-Diklorobenzen",
      "cid:7239"
     ],
     [
      "Diklorvos",
      "cid:3039"
     ],
     [
      "Klordekon",
      "cid:299"
     ],
     [
      "Mirex",
      "cid:16945"
     ],
     [
      "Dimetoat",
      "cid:3082"
     ],
     [
      "Sodyum florosilikat",
      "cid:28127"
     ],
     [
      "Kalsiyum arsenat",
      "cid:24501"
     ],
     [
      "1,2-Dibromo-3-kloropropan",
      "cid:7280"
     ],
     [
      "Transflutrin",
      "cid:656612"
     ],
     [
      "Metomil",
      "cid:4109"
     ],
     [
      "Tetretil pirofosfat",
      "cid:7873"
     ],
     [
      "Trizodyum arsenat",
      "cid:47275"
     ],
     [
      "Fenitrotiyon",
      "cid:31200"
     ],
     [
      "Amitraz",
      "cid:36324"
     ],
     [
      "Diflubenzuron",
      "cid:37123"
     ],
     [
      "Tiyametoksam",
      "cid:107646"
     ],
     [
      "Asefat",
      "cid:1982"
     ],
     [
      "Tetrametrin",
      "cid:83975"
     ],
     [
      "Propoksur",
      "cid:4944"
     ],
     [
      "Metoksiklor",
      "cid:4115"
     ],
     [
      "Disulfoton",
      "cid:3118"
     ],
     [
      "Dinoseb",
      "cid:6950"
     ],
     [
      "Forat",
      "cid:4790"
     ],
     [
      "Sihalotrin",
      "cid:5281873"
     ],
     [
      "Metrifonat",
      "cid:5853"
     ],
     [
      "Pentaklorobenzen",
      "cid:11855"
     ],
     [
      "(E)-Monokrotofos",
      "cid:5371562"
     ],
     [
      "Piriproksifen",
      "cid:91753"
     ],
     [
      "Etiyon",
      "cid:3286"
     ],
     [
      "Kumafos",
      "cid:2871"
     ],
     [
      "Kurşun hidrojen arsenat",
      "cid:24572"
     ],
     [
      "Dikofol",
      "cid:8268"
     ],
     [
      "Fentiyon",
      "cid:3346"
     ],
     [
      "Fenotrin",
      "cid:4767"
     ],
     [
      "Siflutrin",
      "cid:104926"
     ],
     [
      "Dinitro-orto-kresol",
      "cid:10800"
     ],
     [
      "Fenoksikarb",
      "cid:51605"
     ],
     [
      "Temefos",
      "cid:5392"
     ],
     [
      "Azinfos-metil",
      "cid:2268"
     ],
     [
      "Metamidofos",
      "cid:4096"
     ],
     [
      "Veratridin",
      "cid:6280"
     ],
     [
      "Metopren",
      "cid:5366546"
     ],
     [
      "Dikloro difenil dikloroetilen",
      "cid:3035"
     ],
     [
      "Praletrin",
      "cid:9839306"
     ],
     [
      "Siromazin",
      "cid:47866"
     ],
     [
      "Paraokson",
      "cid:9395"
     ],
     [
      "1,1-Dikloro-2,2-bis(p-klorofenil)etan",
      "cid:6294"
     ],
     [
      "Pirimikarb",
      "cid:31645"
     ],
     [
      "Etofenproks",
      "cid:71245"
     ],
     [
      "Dinotefuran",
      "cid:197701"
     ],
     [
      "Spinosad",
      "cid:17754356"
     ],
     [
      "Mevinfos",
      "cid:9560"
     ],
     [
      "Fenvalerat",
      "cid:3347"
     ],
     [
      "Metam-sodyum",
      "cid:5366415"
     ],
     [
      "Lufenuron",
      "cid:71777"
     ],
     [
      "Klordimeform",
      "cid:22544"
     ],
     [
      "Pirimifos-metil",
      "cid:34526"
     ],
     [
      "Bendiokarb",
      "cid:2314"
     ],
     [
      "Fosmet",
      "cid:12901"
     ],
     [
      "Fosfamidon",
      "cid:25750"
     ],
     [
      "Klorfenapir",
      "cid:91778"
     ],
     [
      "Aletrin",
      "cid:11442"
     ],
     [
      "Ometoat",
      "cid:14210"
     ],
     [
      "Dioksation",
      "cid:6531"
     ],
     [
      "Foksim",
      "cid:26927"
     ],
     [
      "Klorfenvinfos",
      "cid:10107"
     ],
     [
      "Sulfotep",
      "cid:19395"
     ],
     [
      "Azinfos-etil",
      "cid:17531"
     ],
     [
      "Metidatiyon",
      "cid:13709"
     ],
     [
      "Fosalon",
      "cid:4793"
     ],
     [
      "(E,E)-Hidrametilnon",
      "cid:5281875"
     ],
     [
      "Paratiyon-metil",
      "cid:4130"
     ],
     [
      "Metiyokarb",
      "cid:16248"
     ],
     [
      "Azametifos",
      "cid:71482"
     ],
     [
      "Doramektin",
      "cid:6436133"
     ],
     [
      "Selamektin",
      "cid:9578507"
     ],
     [
      "Fenobukarb",
      "cid:19588"
     ],
     [
      "Malaokson",
      "cid:15415"
     ],
     [
      "İzobenzan",
      "cid:9271"
     ],
     [
      "Fenamifos",
      "cid:31070"
     ],
     [
      "Karbosulfan",
      "cid:41384"
     ],
     [
      "Oksamil",
      "cid:31657"
     ],
     [
      "Etoprofos",
      "cid:3289"
     ],
     [
      "Bifentrin",
      "cid:54901"
     ],
     [
      "Kloretoksifos",
      "cid:91655"
     ],
     [
      "Fonofos",
      "cid:13676"
     ],
     [
      "Resmetrin",
      "cid:5053"
     ],
     [
      "Naled",
      "cid:4420"
     ],
     [
      "Flumetrin",
      "cid:6033664"
     ],
     [
      "Etil p-nitrofenil benzenetiyofosfonat",
      "cid:16421"
     ],
     [
      "Bioaletrin",
      "cid:15558638"
     ],
     [
      "Demeton-S",
      "cid:24723"
     ],
     [
      "Karbofenotion",
      "cid:13081"
     ],
     [
      "(E)-Nitenpiram",
      "cid:3034287"
     ],
     [
      "Nitiyazin",
      "cid:3033155"
     ],
     [
      "Silafluofen",
      "cid:92430"
     ]
    ]
   },
   {
    "title": "Herbisitler",
    "items": [
     [
      "Sodyum klorat",
      "cid:516902"
     ],
     [
      "Arsenik asit",
      "cid:234"
     ],
     [
      "Paraquat",
      "cid:15938"
     ],
     [
      "Sulfamik asit",
      "cid:5987"
     ],
     [
      "Kokodilik asit",
      "cid:2513"
     ],
     [
      "Potasyum siyanat",
      "cid:11378442"
     ],
     [
      "Amitrol",
      "cid:1639"
     ],
     [
      "Diuron",
      "cid:3120"
     ],
     [
      "MCPA",
      "cid:7204"
     ],
     [
      "Trifluralin",
      "cid:5569"
     ],
     [
      "Alaklor",
      "cid:2078"
     ],
     [
      "Dikuat dibromit",
      "cid:6794"
     ],
     [
      "Amonyum sulfamat",
      "cid:24482"
     ],
     [
      "(RS)-Glufosin",
      "cid:4794"
     ],
     [
      "Butaklor",
      "cid:31677"
     ],
     [
      "Nitrofen",
      "cid:15787"
     ],
     [
      "Dikamba",
      "cid:3030"
     ],
     [
      "Metil izotiyosiyanat",
      "cid:11167"
     ],
     [
      "Fentin asetat",
      "cid:9909408"
     ],
     [
      "Heksazinon",
      "cid:39965"
     ],
     [
      "Bromoksinil",
      "cid:15531"
     ],
     [
      "Propanil",
      "cid:4933"
     ],
     [
      "Simazin",
      "cid:5216"
     ],
     [
      "Diklobenil",
      "cid:3031"
     ],
     [
      "Asetoklor",
      "cid:1988"
     ],
     [
      "Metribuzin",
      "cid:30479"
     ],
     [
      "Bromasil",
      "cid:9411"
     ],
     [
      "Mesotrion",
      "cid:175967"
     ],
     [
      "Terbutilazin",
      "cid:22206"
     ],
     [
      "Asulam",
      "cid:18752"
     ],
     [
      "Tebutiyuron",
      "cid:5383"
     ],
     [
      "Bentazon",
      "cid:2328"
     ],
     [
      "Siperkuat",
      "cid:39484"
     ],
     [
      "Klorotoluron",
      "cid:27375"
     ],
     [
      "Klortiyamid",
      "cid:2734819"
     ],
     [
      "Bensulid",
      "cid:12932"
     ],
     [
      "Benfluralin",
      "cid:2319"
     ],
     [
      "Pendimetalin",
      "cid:38479"
     ],
     [
      "Dazomet",
      "cid:10788"
     ],
     [
      "Asifluorfen",
      "cid:44073"
     ],
     [
      "Klomazon",
      "cid:54778"
     ],
     [
      "Metolaklor",
      "cid:4169"
     ],
     [
      "Bifenoks",
      "cid:39230"
     ],
     [
      "Metil arsonik asit",
      "cid:8948"
     ],
     [
      "Kloroksuron",
      "cid:16115"
     ],
     [
      "Monosodyum metil arsenat",
      "cid:23664719"
     ],
     [
      "Metsulfuron-metil",
      "cid:52999"
     ],
     [
      "Kloramben",
      "cid:8630"
     ],
     [
      "Fluometuron",
      "cid:16562"
     ],
     [
      "Aklonifen",
      "cid:92389"
     ],
     [
      "Daminozid",
      "cid:15331"
     ],
     [
      "Bilanafos",
      "cid:5462314"
     ],
     [
      "Klorprofam",
      "cid:2728"
     ],
     [
      "Dimetenamid",
      "cid:91744"
     ],
     [
      "İmazapik",
      "cid:91770"
     ],
     [
      "Tiyobenkarb",
      "cid:34192"
     ],
     [
      "Metazol",
      "cid:4690"
     ],
     [
      "Monolinuron",
      "cid:15629"
     ],
     [
      "Prometon",
      "cid:4928"
     ],
     [
      "2,2-Dikloropropanoik asit",
      "cid:6418"
     ],
     [
      "Linuron",
      "cid:9502"
     ],
     [
      "Maleik hidrazid",
      "cid:21954"
     ],
     [
      "İoksinil",
      "cid:15530"
     ],
     [
      "Orizalin",
      "cid:29393"
     ],
     [
      "Siyanazin",
      "cid:30773"
     ],
     [
      "Dinoterb",
      "cid:14994"
     ],
     [
      "Propaklor",
      "cid:4931"
     ],
     [
      "Kletodim",
      "cid:136469009"
     ],
     [
      "İzoksaben",
      "cid:73672"
     ],
     [
      "Klortal-dimetil",
      "cid:2943"
     ],
     [
      "Laktofen",
      "cid:62276"
     ],
     [
      "İmazakin",
      "cid:54739"
     ],
     [
      "Diflufenikan",
      "cid:91735"
     ],
     [
      "Klorsulfuron",
      "cid:47491"
     ],
     [
      "Lenasil",
      "cid:16559"
     ],
     [
      "İzoproturon",
      "cid:36679"
     ],
     [
      "Tribenuron-metil",
      "cid:153909"
     ],
     [
      "Ditiyopir",
      "cid:91757"
     ],
     [
      "Fluroksipir",
      "cid:50465"
     ],
     [
      "S-Etil dipropiltiyokarbamat",
      "cid:12968"
     ],
     [
      "Trialat",
      "cid:5543"
     ],
     [
      "Butralin",
      "cid:36565"
     ],
     [
      "Kinklorak",
      "cid:91739"
     ],
     [
      "Sulfometuron metil",
      "cid:52997"
     ],
     [
      "(RS)-Etofumesat",
      "cid:33360"
     ],
     [
      "Flufenaset",
      "cid:86429"
     ],
     [
      "Kinmerak",
      "cid:91749"
     ],
     [
      "Metamitron",
      "cid:38854"
     ],
     [
      "Oksifluorfen",
      "cid:39327"
     ],
     [
      "Endotal",
      "cid:3225"
     ]
    ]
   },
   {
    "title": "Fungisitler",
    "items": [
     [
      "Bakır (II) sülfat",
      "cid:24462"
     ],
     [
      "Ksanten",
      "cid:7107"
     ],
     [
      "Kaptan",
      "cid:8606"
     ],
     [
      "Paklobutrazol",
      "cid:73671"
     ],
     [
      "Tiram",
      "cid:5455"
     ],
     [
      "Karbendazim",
      "cid:25429"
     ],
     [
      "Zineb",
      "cid:3032296"
     ],
     [
      "Benomil",
      "cid:28780"
     ],
     [
      "Klorotalonil",
      "cid:15910"
     ],
     [
      "Propikonazol",
      "cid:43234"
     ],
     [
      "Laminarin",
      "cid:439306"
     ],
     [
      "İprodion",
      "cid:37517"
     ],
     [
      "Benzizotiyazolinon",
      "cid:17520"
     ],
     [
      "Bakır oksiklorür",
      "cid:11969527"
     ],
     [
      "Mankozeb",
      "cid:3034368"
     ],
     [
      "Kintozen",
      "cid:6720"
     ],
     [
      "Folpet",
      "cid:8607"
     ],
     [
      "Propamokarb",
      "cid:32490"
     ],
     [
      "Azoksistrobin",
      "cid:3034285"
     ],
     [
      "Metalaksil",
      "cid:42586"
     ],
     [
      "Asibenzolar-S-metil",
      "cid:86412"
     ],
     [
      "Miklobutanil",
      "cid:6336"
     ],
     [
      "Anilazin",
      "cid:7541"
     ],
     [
      "Pirimetanil",
      "cid:91650"
     ],
     [
      "Trifeniltin hidroksit",
      "cid:9907219"
     ],
     [
      "(2RS,3SR)-Epoksikonazol",
      "cid:57484772"
     ],
     [
      "(RS)-Famoksadon",
      "cid:213032"
     ],
     [
      "Flusilazol",
      "cid:73675"
     ],
     [
      "Fenamidon",
      "cid:10403199"
     ],
     [
      "Ziram",
      "cid:8722"
     ],
     [
      "Heksakonazol",
      "cid:66461"
     ],
     [
      "İodopropinil butilkarbamat",
      "cid:62097"
     ],
     [
      "Pensikuron",
      "cid:91692"
     ],
     [
      "Fuberidazol",
      "cid:19756"
     ],
     [
      "Tiyofanat-metil",
      "cid:3032791"
     ],
     [
      "Fenpropimorf",
      "cid:93365"
     ],
     [
      "Difenokonazol",
      "cid:86173"
     ],
     [
      "Binapakril",
      "cid:10234"
     ],
     [
      "Fluopiram",
      "cid:11158353"
     ],
     [
      "Pirazofos",
      "cid:26033"
     ],
     [
      "Asibenzolar",
      "cid:10171321"
     ],
     [
      "Diklofluanid",
      "cid:14145"
     ],
     [
      "Boskalid",
      "cid:213013"
     ],
     [
      "Fenarimol",
      "cid:43226"
     ],
     [
      "Fludioksonil",
      "cid:86398"
     ],
     [
      "Siprokonazol",
      "cid:86132"
     ],
     [
      "Dikloran",
      "cid:7430"
     ],
     [
      "Triadimefon",
      "cid:39385"
     ],
     [
      "Ferbam",
      "cid:26710"
     ],
     [
      "Dietofenkarb",
      "cid:91742"
     ],
     [
      "Protiyokonazol",
      "cid:6451142"
     ],
     [
      "Tolilfluanid",
      "cid:12898"
     ],
     [
      "(EZ)-Simoksanil",
      "cid:42614"
     ],
     [
      "Ditiyanon",
      "cid:18771"
     ],
     [
      "Bitertanol",
      "cid:91656"
     ],
     [
      "Fluazinam",
      "cid:91731"
     ],
     [
      "Diklon",
      "cid:8342"
     ],
     [
      "Fluopikolid",
      "cid:11159021"
     ],
     [
      "Edifenfos",
      "cid:28292"
     ],
     [
      "Siyazofamid",
      "cid:9862076"
     ]
    ]
   }
  ]
 },
 {
  "id": "gida",
  "title": "Gıda Kimyası",
  "groups": [
   {
    "title": "Tatlandırıcılar",
    "items": [
     [
      "Fruktoz",
      "cid:5984"
     ],
     [
      "Laktitol",
      "cid:157355"
     ],
     [
      "İnvert şeker",
      "cid:21924868"
     ],
     [
      "Filodulsin",
      "cid:146694"
     ]
    ]
   },
   {
    "title": "Gıda katkı maddeleri (E kodları)",
    "items": [
     [
      "Karbondioksit",
      "cid:280",
      "E 290"
     ],
     [
      "Sülfürik asit",
      "cid:1118",
      "E 513"
     ],
     [
      "Sodyum bikarbonat",
      "cid:516892",
      "E 500(ii)"
     ],
     [
      "Sodyum hidroksit",
      "cid:14798",
      "E 524"
     ],
     [
      "Silisyum dioksit",
      "cid:24261",
      "E 551"
     ],
     [
      "Kalsiyum Karbonat",
      "cid:10112",
      "E 170"
     ],
     [
      "Kükürtdioksit",
      "cid:1119",
      "E 220"
     ],
     [
      "Sodyum karbonat",
      "cid:10340",
      "E 500(i)"
     ],
     [
      "Fosforik asit",
      "cid:1004",
      "E 338"
     ],
     [
      "Monosodyum glutamat",
      "cid:23672308",
      "E 621"
     ],
     [
      "Kalsiyum hidroksit",
      "cid:14777",
      "E 526"
     ],
     [
      "Kalsiyum oksit",
      "cid:14778",
      "E 529"
     ],
     [
      "Boraks",
      "cid:10219853",
      "E 285"
     ],
     [
      "Glutamik asit",
      "cid:611",
      "E 620"
     ],
     [
      "Potasyum hidroksit",
      "cid:14797",
      "E 525"
     ],
     [
      "Potasyum klorür",
      "cid:4873",
      "E 508"
     ],
     [
      "Sodyum nitrat",
      "cid:24268",
      "E 251"
     ],
     [
      "Potasyum karbonat",
      "cid:11430",
      "E 501"
     ],
     [
      "Benzoik Asit",
      "cid:243",
      "E 210"
     ],
     [
      "Sodyum sülfat",
      "cid:24436",
      "E 514"
     ],
     [
      "Kalsiyum klorür",
      "cid:24854",
      "E 509"
     ],
     [
      "Magnezyum oksit",
      "cid:14792",
      "E 530"
     ],
     [
      "Amonyum sülfat",
      "cid:24538",
      "E 517"
     ],
     [
      "Demir(III) oksit",
      "cid:518696",
      "E 172(ii)"
     ],
     [
      "Şellak",
      "cid:6850749",
      "E 904"
     ],
     [
      "Sodyum nitrit",
      "cid:23668193",
      "E 250"
     ],
     [
      "Kalsiyum sülfat",
      "cid:24497",
      "E 516"
     ],
     [
      "Amonyum hidroksit",
      "cid:14923",
      "E 527"
     ],
     [
      "Sodyum asetat",
      "cid:517045",
      "E 262"
     ],
     [
      "Siklamat",
      "cid:23665706",
      "E 952(iv)"
     ],
     [
      "Alüminyum sülfat",
      "cid:24850",
      "E 520"
     ],
     [
      "Potasyum sülfat",
      "cid:24507",
      "E 515"
     ],
     [
      "Magnezyum klorür",
      "cid:24584",
      "E 511"
     ],
     [
      "Magnezyum karbonat",
      "cid:11029",
      "E 504"
     ],
     [
      "Sodyum tiyosülfat",
      "cid:24477",
      "E 539"
     ],
     [
      "Magnezyum hidroksit",
      "cid:14791",
      "E 528"
     ],
     [
      "Amonyum hidrojen karbonat",
      "cid:14013",
      "E 503(ii)"
     ],
     [
      "Sodyum sülfit",
      "cid:24437",
      "E 221"
     ],
     [
      "Sodyum Benzoat",
      "cid:517055",
      "E 211"
     ],
     [
      "Potasyum alüminyum sülfat dodekahidrat",
      "cid:62667",
      "E 522"
     ],
     [
      "Potasyum ferrosiyanür",
      "cid:9605257",
      "E 536"
     ],
     [
      "Kalay klorür",
      "cid:24479",
      "E 512"
     ],
     [
      "Asesulfam potasyum",
      "cid:11074431",
      "E 950"
     ],
     [
      "Sodyum lauryl sülfat",
      "cid:3423265",
      "E 487"
     ],
     [
      "Potasyum asetat",
      "cid:517044",
      "E 261"
     ],
     [
      "Fitik asit",
      "cid:890",
      "E 391"
     ],
     [
      "Sodyum bisülfat",
      "cid:516919",
      "E 514(ii)"
     ],
     [
      "Potasyum sorbat",
      "cid:23676745",
      "E 202"
     ],
     [
      "Potasyum sodyum L-tartrat tetrahidrat",
      "cid:165453",
      "E 337"
     ],
     [
      "Kalsiyum asetat",
      "cid:6116",
      "E 263"
     ],
     [
      "Maltitol",
      "cid:493591",
      "E 965"
     ],
     [
      "Potasyum hidrojen tartrat",
      "cid:21930556",
      "E 336"
     ],
     [
      "Potasyum iyodat",
      "cid:23665710",
      "E 917"
     ],
     [
      "Karmoizin",
      "cid:19118",
      "E 122"
     ],
     [
      "Potasyum hidrojen karbonat",
      "cid:516893",
      "E 501(ii)"
     ],
     [
      "Potasyum persulfat",
      "cid:24412",
      "E 922"
     ],
     [
      "Kalsiyum glukonat",
      "cid:9290",
      "E 578"
     ],
     [
      "Potasyum bisülfat",
      "cid:516920",
      "E 515(ii)"
     ],
     [
      "Sodyum format",
      "cid:2723810",
      "E 237"
     ],
     [
      "Tokol",
      "cid:14986",
      "E 306"
     ],
     [
      "Natamisin",
      "cid:5284447",
      "E 235"
     ],
     [
      "Sodyum metabisülfit",
      "cid:656671",
      "E 223"
     ],
     [
      "Nitrosil klorür",
      "cid:17601",
      "E 919"
     ],
     [
      "Trizodyum sitrat",
      "cid:6224",
      "E 331iii"
     ],
     [
      "Potasyum benzoat",
      "cid:23661960",
      "E 212"
     ],
     [
      "Oksitetrasiklin",
      "cid:54675779",
      "E 703"
     ],
     [
      "Potasyum metabisülfit",
      "cid:28019",
      "E 224"
     ],
     [
      "Tribasik potasyum fosfat",
      "cid:62657",
      "E 340(iii)"
     ],
     [
      "Trizodyum fosfat",
      "cid:24243",
      "E 339(iii)"
     ],
     [
      "Kalsiyum benzoat",
      "cid:62425",
      "E 213"
     ],
     [
      "Monobasik potasyum fosfat",
      "cid:24506",
      "E 340(i)"
     ],
     [
      "Diamonyum fosfat",
      "cid:24540",
      "E 342(ii)"
     ],
     [
      "Tagatoz",
      "cid:92092",
      "E 963"
     ],
     [
      "Eritrosin",
      "cid:3259",
      "E 127"
     ],
     [
      "Tripotasyum sitrat",
      "cid:13344",
      "E 332"
     ],
     [
      "Potasyum nitrit",
      "cid:516910",
      "E 249"
     ],
     [
      "Amonyum persulfat",
      "cid:62648",
      "E 923"
     ],
     [
      "Dibasik sodyum fosfat",
      "cid:24203",
      "E 339(ii)"
     ],
     [
      "Çinko asetat",
      "cid:11192",
      "E 650"
     ],
     [
      "Monokalsyum fosfat",
      "cid:24454",
      "E 341(i)"
     ],
     [
      "Monoamonyum fosfat",
      "cid:24402",
      "E 342(i)"
     ],
     [
      "Klortetrasiklin",
      "cid:54675777",
      "E 702"
     ],
     [
      "Sodyum tripolifosfat",
      "cid:24455",
      "E 451"
     ],
     [
      "Dokusat sodyum",
      "cid:23673837",
      "E 480"
     ],
     [
      "Yeşil S",
      "cid:91525",
      "E 142"
     ],
     [
      "Amonyum alüminyum sülfat",
      "cid:24566",
      "E 523"
     ],
     [
      "Sodyum propionat",
      "cid:2723816",
      "E 281"
     ],
     [
      "Sodyum askorbat",
      "cid:23667548",
      "E 301"
     ],
     [
      "Dibasik potasyum fosfat",
      "cid:24450",
      "E 340(ii)"
     ],
     [
      "Dikalsyum fosfat",
      "cid:24441",
      "E 341(ii)"
     ],
     [
      "Monosodyum fosfat",
      "cid:24204",
      "E 339(i)"
     ],
     [
      "Dizodyum 2-(1,3-diokso-2,3-dihidro-1H-inden-2-il)kinolin-6,8-disulfonat",
      "cid:24671",
      "E 104"
     ],
     [
      "Spiramisin",
      "cid:5356392",
      "E 710"
     ],
     [
      "Kalsiyum iyodat",
      "cid:24619",
      "E 916"
     ],
     [
      "Benzatin benzilpenisilin",
      "cid:15232",
      "E 708"
     ],
     [
      "Metilparaben",
      "cid:7456",
      "E 218"
     ],
     [
      "İnosinik asit",
      "cid:797",
      "E 630"
     ],
     [
      "Magnezyum stearat",
      "cid:11177",
      "E 572"
     ],
     [
      "Kalsiyum propionat",
      "cid:19999",
      "E 282"
     ],
     [
      "Sodyum ferosiyanid",
      "cid:26129",
      "E 535"
     ],
     [
      "Kalsiyum sitrat",
      "cid:13136",
      "E 333"
     ],
     [
      "Kalsiyum peroksit",
      "cid:14779",
      "E 930"
     ],
     [
      "Potasyum hidrojen sülfit",
      "cid:23663620",
      "E 228"
     ],
     [
      "Kalsiyum sülfit",
      "cid:10154041",
      "E 226"
     ],
     [
      "Kalsiyum format",
      "cid:10997",
      "E 238"
     ],
     [
      "Kalsiyum DL-laktat",
      "cid:13144",
      "E 327"
     ],
     [
      "Butilen glikol",
      "cid:7896",
      "E 1502"
     ],
     [
      "Karboksimetil seluloz",
      "cid:24748",
      "E 466"
     ],
     [
      "Neotam",
      "cid:9810996",
      "E 961"
     ],
     [
      "Nisin",
      "cid:16219761",
      "E 234"
     ],
     [
      "Potasyum propionat",
      "cid:23663619",
      "E 283"
     ],
     [
      "Dimetil dikarbonat",
      "cid:3086",
      "E 242"
     ],
     [
      "Briliant blak BN",
      "cid:17293",
      "E 151"
     ],
     [
      "Sodyum sorbat",
      "cid:23665582",
      "E 201"
     ],
     [
      "Hipromeloz",
      "cid:57503849",
      "E 464"
     ],
     [
      "İelov 2G",
      "cid:22842",
      "E 107"
     ],
     [
      "Kalsiyum sorbat",
      "cid:6433506",
      "E 203"
     ],
     [
      "Etilparaben",
      "cid:8434",
      "E 214"
     ],
     [
      "Fast ielov AB",
      "cid:75918",
      "E 105"
     ],
     [
      "Sodyum laktat",
      "cid:23666456",
      "E 325"
     ],
     [
      "Kalsiyum bisülfit",
      "cid:26268",
      "E 227"
     ],
     [
      "2-Fenilfenol",
      "cid:7017",
      "E 231"
     ],
     [
      "Metil seluloz",
      "cid:51063134",
      "E 461"
     ],
     [
      "Kalsiyum silikat",
      "cid:14941",
      "E 552"
     ],
     [
      "Dizodyum 5'-inosinat",
      "cid:135414245",
      "E 631"
     ],
     [
      "Demir(II) karbonat",
      "cid:11248",
      "E 505"
     ],
     [
      "Magnezyum sitrat",
      "cid:8949",
      "E 345"
     ],
     [
      "Kalsiyum bromat",
      "cid:61478",
      "E 924b"
     ],
     [
      "Kloropentafluoroetan",
      "cid:6430",
      "E 945"
     ],
     [
      "Brovn HT",
      "cid:6536776",
      "E 155"
     ],
     [
      "Amonyum demir(III) sitrat",
      "cid:3080636",
      "E 381"
     ],
     [
      "Dizodyum 5'-guanilat",
      "cid:135414246",
      "E 627"
     ],
     [
      "Alüminyum silikat",
      "cid:10313254",
      "E 559"
     ],
     [
      "Prokain Benzilpenisilin",
      "cid:5903",
      "E 707"
     ],
     [
      "Ferrous gluconate",
      "cid:9291",
      "E 579"
     ],
     [
      "Kalsiyum L-tartrat",
      "cid:9815471",
      "E 354"
     ],
     [
      "Red 2G",
      "cid:19522",
      "E 128"
     ],
     [
      "Trietil sitrat",
      "cid:6506",
      "E 1505"
     ],
     [
      "Sodyum pirofosfat",
      "cid:24403",
      "E 450(iii)"
     ],
     [
      "Patent blue V",
      "cid:77073",
      "E 131"
     ],
     [
      "Sodyum D-glukonat",
      "cid:23672301",
      "E 576"
     ],
     [
      "Sodyum eritorbat",
      "cid:23683938",
      "E 316"
     ],
     [
      "Dizodyum pirofosfat",
      "cid:9837369",
      "E 450(i)"
     ],
     [
      "Polisorbat 80",
      "cid:5281955",
      "E 433"
     ],
     [
      "Neohesperidin dihidrokalon",
      "cid:30231",
      "E 959"
     ],
     [
      "İndantren",
      "cid:6690",
      "E 130"
     ],
     [
      "(E/Z)-Azodikarbonamit",
      "cid:31269",
      "E 927a"
     ],
     [
      "Propilparaben",
      "cid:7175",
      "E 216"
     ],
     [
      "Demir(II) laktat",
      "cid:22197",
      "E 585"
     ],
     [
      "Dioksijen",
      "cid:977",
      "E 948"
     ],
     [
      "Potasyum silikat",
      "cid:66200",
      "E 560"
     ],
     [
      "Sodyum adipat",
      "cid:24073",
      "E 356"
     ],
     [
      "Alitam",
      "cid:64763",
      "E 956"
     ],
     [
      "Fast green FCF",
      "cid:16887",
      "E 143"
     ],
     [
      "Siklamik asit",
      "cid:7533",
      "E 952"
     ],
     [
      "Monopotasyum L-glutamat",
      "cid:23669634",
      "E 622"
     ],
     [
      "Etil galat",
      "cid:13250",
      "E 313"
     ],
     [
      "Dehidroasetik asit",
      "cid:54678494",
      "E 265"
     ],
     [
      "Food orang 2",
      "cid:16868",
      "E 111"
     ],
     [
      "Dizodyum sitrat",
      "cid:8950",
      "E 331ii"
     ],
     [
      "D&C red 7",
      "cid:9571018",
      "E 180"
     ],
     [
      "Alkanin",
      "cid:72521",
      "E 103"
     ],
     [
      "Poligliserol polirisinoleat",
      "cid:9843407",
      "E 476"
     ],
     [
      "Apokarotenal",
      "cid:5478003",
      "E 160e"
     ],
     [
      "Askorbil stearat",
      "cid:54725318",
      "E 305"
     ],
     [
      "Sodyum alüminyum sülfat",
      "cid:24939",
      "E 521"
     ],
     [
      "Amonyum DL-laktat",
      "cid:62358",
      "E 328"
     ],
     [
      "Potasyum adipat",
      "cid:9794493",
      "E 357"
     ],
     [
      "Sitrus red 2",
      "cid:22830",
      "E 121"
     ],
     [
      "Laktobionik asit",
      "cid:7314",
      "E 399"
     ],
     [
      "Magnezyum bikarbonat",
      "cid:102204",
      "E 504(ii)"
     ],
     [
      "Sodyum kalsiyum edetate",
      "cid:6109",
      "E 385"
     ],
     [
      "Potasyum DL-laktat",
      "cid:23671663",
      "E 326"
     ],
     [
      "Tilosin",
      "cid:5280440",
      "E 713"
     ],
     [
      "Oktafluorosiklobutan",
      "cid:8263",
      "E 946"
     ],
     [
      "Sitranaksantin",
      "cid:6436724",
      "E 161i"
     ],
     [
      "Sodyum malat",
      "cid:8736",
      "E 350"
     ],
     [
      "Kalsiyum malat",
      "cid:167659",
      "E 352"
     ],
     [
      "Dihidrogen",
      "cid:783",
      "E 949"
     ],
     [
      "Monosodyum sitrat",
      "cid:21982747",
      "E 331i"
     ],
     [
      "Potasyum L-askorbat",
      "cid:23687519",
      "E 303"
     ],
     [
      "Ponso 6R",
      "cid:165025",
      "E 126"
     ],
     [
      "Hidroksipropil seluloz",
      "cid:123706",
      "E 463"
     ],
     [
      "Sodyum aluminosilikat",
      "cid:19758701",
      "E 554"
     ],
     [
      "Kalsiyum fumarat",
      "cid:24384",
      "E 367"
     ],
     [
      "Skarlet GN",
      "cid:76745",
      "E 125"
     ],
     [
      "Dipotasyum malat",
      "cid:164689",
      "E 351"
     ],
     [
      "Oleandomisin",
      "cid:72493",
      "E 704"
     ],
     [
      "Potasyum glukonat",
      "cid:16760467",
      "E 577"
     ],
     [
      "Magnezyum diglutamat",
      "cid:4092622",
      "E 625"
     ],
     [
      "Virginiamisin grup",
      "cid:5674",
      "E 711"
     ],
     [
      "Kalsiyum pirofosfat",
      "cid:24632",
      "E 540"
     ],
     [
      "Sodyum orto-fenilfenat",
      "cid:23675735",
      "E 232"
     ],
     [
      "Magnezyum fosfat",
      "cid:24439",
      "E 343"
     ],
     [
      "Monoamonyum glutamat",
      "cid:24200",
      "E 624"
     ],
     [
      "Dibasik magnezyum fosfat",
      "cid:123955",
      "E 343(ii)"
     ],
     [
      "Food orang 7",
      "cid:6391647",
      "E 160f"
     ],
     [
      "Tribasik amonyum sitrat",
      "cid:18954",
      "E 380"
     ],
     [
      "Monokalsyum sitrat",
      "cid:57462251",
      "E 333i"
     ],
     [
      "δ-Tokoferol",
      "cid:92094",
      "E 309"
     ]
    ]
   }
  ]
 },
 {
  "id": "atc",
  "title": "İlaç Rehberi (ATC)",
  "groups": [
   {
    "title": "A · Sindirim sistemi ve metabolizma",
    "items": [
     [
      "Sodyum klorür",
      "cid:5234",
      "ATC A12CA01"
     ],
     [
      "Hidrojen peroksit",
      "cid:784",
      "ATC A01AB02"
     ],
     [
      "Semaglutid",
      "cid:56843331",
      "ATC A10BJ06"
     ],
     [
      "Magnezyum sülfat",
      "cid:24083",
      "ATC A06AD04"
     ],
     [
      "Alüminyum hidroksit",
      "cid:10176082",
      "ATC A02AB01"
     ],
     [
      "THC",
      "cid:16078",
      "ATC A04AD10"
     ],
     [
      "Skopolamin",
      "cid:153311",
      "ATC A04AD01"
     ],
     [
      "Sodyum florür",
      "cid:5235",
      "ATC A01AA01"
     ],
     [
      "Karnitin",
      "cid:288",
      "ATC A16AA01"
     ],
     [
      "Zinc sulfate",
      "cid:24424",
      "ATC A12CB01"
     ],
     [
      "Klorheksidin",
      "cid:9552079",
      "ATC A01AB03"
     ],
     [
      "Ranitidin",
      "cid:5039",
      "ATC A02BA02"
     ],
     [
      "Kaolin",
      "cid:92024769",
      "ATC A07BC02"
     ],
     [
      "Tirzepatid",
      "cid:156588324",
      "ATC A10BX16"
     ],
     [
      "Nistatin",
      "cid:44424838",
      "ATC A07AA02"
     ],
     [
      "Sulfasalazin",
      "cid:5353980",
      "ATC A07EC01"
     ],
     [
      "Famotidin",
      "cid:3325",
      "ATC A02BA03"
     ],
     [
      "Paromomisin",
      "cid:165580",
      "ATC A07AA06"
     ],
     [
      "Sibutramin",
      "cid:5210",
      "ATC A08AA10"
     ],
     [
      "Liraglutid",
      "cid:16134956",
      "ATC A10BJ02"
     ],
     [
      "Winstrol",
      "cid:25249",
      "ATC A14AA02"
     ],
     [
      "Fentermin",
      "cid:4771",
      "ATC A08AA01"
     ],
     [
      "Akarboz",
      "cid:444254",
      "ATC A10BF01"
     ],
     [
      "Oxandrolone",
      "cid:5878",
      "ATC A14AA08"
     ],
     [
      "Rifaksimin",
      "cid:6436173",
      "ATC A07AA11"
     ],
     [
      "Eksenatid",
      "cid:16157882",
      "ATC A10BJ01"
     ],
     [
      "Minosiklin",
      "cid:51537604",
      "ATC A01AB23"
     ],
     [
      "Hiyosin butilbromür",
      "cid:6852391",
      "ATC A03BB01"
     ],
     [
      "Benzidamin",
      "cid:12555",
      "ATC A01AD02"
     ],
     [
      "Sodyum perborat",
      "cid:5460514",
      "ATC A01AB19"
     ],
     [
      "İnsülin - Glarjin",
      "cid:44146714",
      "ATC A10AE04"
     ],
     [
      "Tropisetron",
      "cid:72165",
      "ATC A04AA03"
     ],
     [
      "Mebeverin",
      "cid:4031",
      "ATC A03AA04"
     ],
     [
      "Magnezyum peroksit",
      "cid:61745",
      "ATC A02AA03"
     ],
     [
      "Sodyum selenit",
      "cid:24934",
      "ATC A12CE02"
     ],
     [
      "DL-Pantenol",
      "cid:4678",
      "ATC A11HA30"
     ],
     [
      "Nabilon",
      "cid:5284592",
      "ATC A04AD11"
     ],
     [
      "Sisaprid",
      "cid:6917698",
      "ATC A03FA02"
     ]
    ]
   },
   {
    "title": "B · Kan ve kan yapıcı organlar",
    "items": [
     [
      "B12 vitamini",
      "cid:184933",
      "ATC B03BA"
     ],
     [
      "Amonyum klorür",
      "cid:25517",
      "ATC B05XA04"
     ],
     [
      "Lizin",
      "cid:866",
      "ATC B05XB03"
     ],
     [
      "Demir tuzu",
      "cid:24393",
      "ATC B03AA07"
     ],
     [
      "Çinko klorür",
      "cid:5727",
      "ATC B05XA12"
     ],
     [
      "Demir(II) klorür",
      "cid:24458",
      "ATC B03AA05"
     ],
     [
      "Siyanokobalamin",
      "cid:16212801",
      "ATC B03BA01"
     ],
     [
      "Hidroksokobalamin",
      "cid:44475014",
      "ATC B03BA03"
     ],
     [
      "Fondaparinuks",
      "cid:5282448",
      "ATC B01AX05"
     ],
     [
      "Karbakol",
      "cid:5831",
      "ATC B05XA04"
     ],
     [
      "Dikumarol",
      "cid:54676038",
      "ATC B01AA01"
     ]
    ]
   },
   {
    "title": "C · Kalp ve damar sistemi",
    "items": [
     [
      "PETN",
      "cid:6518",
      "ATC C01DA05"
     ],
     [
      "Timolol",
      "cid:33624",
      "ATC C07AA06"
     ],
     [
      "Fenilefrin",
      "cid:6041",
      "ATC C01CA06"
     ],
     [
      "Fosfokreatin",
      "cid:587",
      "ATC C01EB06"
     ],
     [
      "Meldonyum",
      "cid:123868",
      "ATC C01EB22"
     ],
     [
      "İzoprenalin",
      "cid:3779",
      "ATC C01CA02"
     ],
     [
      "Pindolol",
      "cid:4828",
      "ATC C07AA03"
     ],
     [
      "Guanfasin",
      "cid:3519",
      "ATC C02AC02"
     ],
     [
      "Pentoksifilin",
      "cid:4740",
      "ATC C04AD03"
     ],
     [
      "Meksiletin",
      "cid:4178",
      "ATC C01BB02"
     ],
     [
      "β-Fruktoz 1,6-bisfosfat",
      "cid:10267",
      "ATC C01EB07"
     ],
     [
      "Benazepril",
      "cid:5362124",
      "ATC C09AA07"
     ],
     [
      "Kinapril",
      "cid:54892",
      "ATC C09AA06"
     ],
     [
      "Klorotiazid",
      "cid:2720",
      "ATC C03AA04"
     ],
     [
      "Diazoksit",
      "cid:3019",
      "ATC C02DA01"
     ],
     [
      "Nimodipin",
      "cid:4497",
      "ATC C08CA06"
     ],
     [
      "Betaksolol",
      "cid:2369",
      "ATC C07AB05"
     ],
     [
      "Kolestiramin",
      "cid:70695640",
      "ATC C10AC01"
     ],
     [
      "Nadolol",
      "cid:39147",
      "ATC C07AA12"
     ],
     [
      "Felodipin",
      "cid:3333",
      "ATC C08CA02"
     ],
     [
      "Dibukain",
      "cid:3025",
      "ATC C05AD04"
     ],
     [
      "Esmolol",
      "cid:59768",
      "ATC C07AB09"
     ]
    ]
   },
   {
    "title": "D · Deri (dermatolojik) ilaçlar",
    "items": [
     [
      "Alüminyum oksit",
      "cid:9989226",
      "ATC D10AX04"
     ],
     [
      "Potasyum permanganat",
      "cid:516875",
      "ATC D08AX06"
     ],
     [
      "Gümüş nitrat",
      "cid:24470",
      "ATC D08AL01"
     ],
     [
      "Alüminyum klorür",
      "cid:24012",
      "ATC D10AX01"
     ],
     [
      "Sodyum hipoklorit",
      "cid:23665760",
      "ATC D08AX07"
     ],
     [
      "Propanol",
      "cid:1031",
      "ATC D08AX03"
     ],
     [
      "Klindamisin",
      "cid:29029",
      "ATC D10AF01"
     ],
     [
      "Gentamisin",
      "cid:3467",
      "ATC D06AX07"
     ],
     [
      "Benzoil Peroksit",
      "cid:7187",
      "ATC D10AE01"
     ],
     [
      "Povidon iyot",
      "cid:410087",
      "ATC D08AG02"
     ],
     [
      "Merkurik klorür",
      "cid:24085",
      "ATC D08AK03"
     ],
     [
      "Ketokonazol",
      "cid:3823",
      "ATC D01AC08"
     ],
     [
      "Triklosan",
      "cid:5564",
      "ATC D08AE04"
     ],
     [
      "Sodyum klorit",
      "cid:24452",
      "ATC D03AX11"
     ],
     [
      "Tiyomersal",
      "cid:5908",
      "ATC D08AK06"
     ],
     [
      "Doksepin",
      "cid:3158",
      "ATC D04AX01"
     ],
     [
      "Merbromin",
      "cid:441373",
      "ATC D08AK04"
     ],
     [
      "Gümüş sülfadiazin",
      "cid:441244",
      "ATC D06BA01"
     ],
     [
      "Kloroksilenol",
      "cid:2723",
      "ATC D08AE05"
     ],
     [
      "Sulfasetamit",
      "cid:5320",
      "ATC D10AF06"
     ],
     [
      "Naftifine",
      "cid:47641",
      "ATC D01AE22"
     ],
     [
      "Asitretin",
      "cid:5284513",
      "ATC D05BB02"
     ],
     [
      "Eflornitin",
      "cid:3009",
      "ATC D11AX16"
     ],
     [
      "Flutikazon",
      "cid:5311101",
      "ATC D07AC17"
     ],
     [
      "Cıva(II) iyodür",
      "cid:24485",
      "ATC D08AK30"
     ],
     [
      "Tiyabendazol",
      "cid:5430",
      "ATC D01AC06"
     ],
     [
      "Tolnaftat",
      "cid:5510",
      "ATC D01AE18"
     ],
     [
      "Kalsipotriol",
      "cid:5288783",
      "ATC D05AX02"
     ],
     [
      "Pensiklovir",
      "cid:4725",
      "ATC D06BB06"
     ]
    ]
   },
   {
    "title": "G · Ürogenital sistem ve cinsiyet hormonları",
    "items": [
     [
      "Apomorfin",
      "cid:6005",
      "ATC G04BE07"
     ],
     [
      "Vardenafil",
      "cid:110634",
      "ATC G04BE09"
     ],
     [
      "Tamsulosin",
      "cid:129211",
      "ATC G04CA02"
     ],
     [
      "Ergometrin",
      "cid:443884",
      "ATC G02AB03"
     ],
     [
      "Oksibutinin",
      "cid:4634",
      "ATC G04BD04"
     ],
     [
      "Dapoksetin",
      "cid:71353",
      "ATC G04BX14"
     ],
     [
      "Mirabegron",
      "cid:9865528",
      "ATC G04BD12"
     ],
     [
      "Fenil salisilat",
      "cid:8361",
      "ATC G04BX12"
     ]
    ]
   },
   {
    "title": "H · Sistemik hormonal ilaçlar",
    "items": [
     [
      "Oksitosin",
      "cid:439302",
      "ATC H01BB02"
     ],
     [
      "Glucagon",
      "cid:16186314",
      "ATC H04AA01"
     ],
     [
      "Potasyum perklorat",
      "cid:24505",
      "ATC H03BC01"
     ],
     [
      "Desmopressin",
      "cid:5311065",
      "ATC H01BA02"
     ],
     [
      "Oktreotid",
      "cid:448601",
      "ATC H01CB02"
     ]
    ]
   },
   {
    "title": "J · Sistemik enfeksiyon ilaçları",
    "items": [
     [
      "Tenofovir",
      "cid:464205",
      "ATC J05AF07"
     ],
     [
      "Trimetoprim/sulfametoksazol",
      "cid:358641",
      "ATC J01EE01"
     ],
     [
      "P-aminosalisilik asit",
      "cid:4649",
      "ATC J04AA01"
     ],
     [
      "Metisilin",
      "cid:6087",
      "ATC J01CF03"
     ],
     [
      "Stavudin",
      "cid:18283",
      "ATC J05AF04"
     ],
     [
      "Flukloksasilin",
      "cid:21319",
      "ATC J01CF05"
     ],
     [
      "Kolistin",
      "cid:131704173",
      "ATC J01XB01"
     ],
     [
      "Rifabutin",
      "cid:6323490",
      "ATC J04AB04"
     ],
     [
      "Roksitromisin",
      "cid:6915744",
      "ATC J01FA06"
     ],
     [
      "Oksasilin",
      "cid:6196",
      "ATC J01CF04"
     ],
     [
      "Dikloksasilin",
      "cid:18381",
      "ATC J01CF01"
     ],
     [
      "Entekavir",
      "cid:153941",
      "ATC J05AF10"
     ],
     [
      "Tigesiklin",
      "cid:5282044",
      "ATC J01AA12"
     ],
     [
      "Sakinavir",
      "cid:441243",
      "ATC J05AE01"
     ],
     [
      "Spektinomisin",
      "cid:15541",
      "ATC J01XX04"
     ],
     [
      "Tinidazol",
      "cid:5479",
      "ATC J01XD02"
     ],
     [
      "Bedakuilin",
      "cid:5388906",
      "ATC J04AK05"
     ],
     [
      "Sefpodoksim",
      "cid:6335986",
      "ATC J01DD13"
     ],
     [
      "(E)-Sefprozil",
      "cid:5281006",
      "ATC J01DC10"
     ],
     [
      "Etionamid",
      "cid:2761171",
      "ATC J04AD03"
     ],
     [
      "Netilmisin",
      "cid:441306",
      "ATC J01GB07"
     ],
     [
      "Kaspofungin",
      "cid:2826718",
      "ATC J02AX04"
     ],
     [
      "Maravirok",
      "cid:3002977",
      "ATC J05AX09"
     ],
     [
      "Valgansiklovir",
      "cid:64147",
      "ATC J05AB14"
     ],
     [
      "Sefdinir",
      "cid:6915944",
      "ATC J01DD15"
     ],
     [
      "Sefaklor",
      "cid:51039",
      "ATC J01DC04"
     ],
     [
      "Capreomycin",
      "cid:135483770",
      "ATC J04AB30"
     ],
     [
      "Lopinavir + Ritonavir",
      "cid:11979606",
      "ATC J05AR10"
     ],
     [
      "Famsiklovir",
      "cid:3324",
      "ATC J05AB09"
     ]
    ]
   },
   {
    "title": "L · Kanser ve bağışıklık ilaçları",
    "items": [
     [
      "Arsenik trioksit",
      "cid:261004",
      "ATC L01XX27"
     ],
     [
      "Sisplatin",
      "cid:5460033",
      "ATC L01XA01"
     ],
     [
      "Vinblastin",
      "cid:241903",
      "ATC L01CA01"
     ],
     [
      "Karboplatin",
      "cid:10339178",
      "ATC L01XA02"
     ],
     [
      "Daktinomisin",
      "cid:457193",
      "ATC L01DA01"
     ],
     [
      "Everolimus",
      "cid:6442177",
      "ATC L01XE10"
     ],
     [
      "Prokarbazin",
      "cid:4915",
      "ATC L01XB01"
     ],
     [
      "Fludarabin fosfat",
      "cid:30751",
      "ATC L01BB05"
     ],
     [
      "Vinorelbin",
      "cid:60780",
      "ATC L01CA04"
     ],
     [
      "Oksaliplatin",
      "cid:43805",
      "ATC L01XA03"
     ],
     [
      "(RS)-Mitotan",
      "cid:4211",
      "ATC L01XX23"
     ],
     [
      "Bendamustin",
      "cid:65628",
      "ATC L01AA09"
     ],
     [
      "Loprolid",
      "cid:657181",
      "ATC L02AE02"
     ],
     [
      "Mitoksantron",
      "cid:4212",
      "ATC L01DB07"
     ],
     [
      "Streptozotosin",
      "cid:29327",
      "ATC L01AD04"
     ],
     [
      "Glatiramer asetat",
      "cid:3081884",
      "ATC L03AX13"
     ],
     [
      "Lomustin",
      "cid:3950",
      "ATC L01AD02"
     ],
     [
      "Kabazitaksel",
      "cid:9854073",
      "ATC L01CD04"
     ],
     [
      "Altretamin",
      "cid:2123",
      "ATC L01XX03"
     ],
     [
      "Fulvestrant",
      "cid:104741",
      "ATC L02BA03"
     ],
     [
      "Esbriet",
      "cid:40632",
      "ATC L04AX05"
     ],
     [
      "Dimetil fumarat",
      "cid:637568",
      "ATC L04AX07"
     ]
    ]
   },
   {
    "title": "M · Kas-iskelet sistemi",
    "items": [
     [
      "Allopurinol",
      "cid:2094",
      "ATC M04AA01"
     ],
     [
      "Nimesulid",
      "cid:4495",
      "ATC M01AX17"
     ],
     [
      "Rofekoksib",
      "cid:5090",
      "ATC M01AH02"
     ],
     [
      "Fenilbutazon",
      "cid:4781",
      "ATC M01AA01"
     ],
     [
      "Carisoprodol",
      "cid:2576",
      "ATC M03BA02"
     ],
     [
      "Metokarbamol",
      "cid:4107",
      "ATC M03BA03"
     ],
     [
      "Nusinersen",
      "cid:124037382",
      "ATC M09AX07"
     ],
     [
      "Atrakuryum",
      "cid:47320",
      "ATC M03AC04"
     ]
    ]
   },
   {
    "title": "N · Sinir sistemi",
    "items": [
     [
      "Eroin",
      "cid:5462328",
      "ATC N07BC06"
     ],
     [
      "Kannabidiol",
      "cid:644019",
      "ATC N03AX24"
     ],
     [
      "Flunitrazepam",
      "cid:3380",
      "ATC N05CD03"
     ],
     [
      "Pentobarbital",
      "cid:4737",
      "ATC N05CA01"
     ],
     [
      "Metamizol",
      "cid:522325",
      "ATC N02BB02"
     ],
     [
      "Kalsiyum siyanamit",
      "cid:56955933",
      "ATC N07BB02"
     ],
     [
      "Klordiazepoksid",
      "cid:2712",
      "ATC N05BA02"
     ],
     [
      "Dekstroamfetamin",
      "cid:5826",
      "ATC N06BA02"
     ],
     [
      "Bromazepam",
      "cid:2441",
      "ATC N05BA08"
     ],
     [
      "Temazepam",
      "cid:5391",
      "ATC N05CD07"
     ],
     [
      "Paraldehit",
      "cid:31264",
      "ATC N05CC05"
     ],
     [
      "Flufenazin",
      "cid:3372",
      "ATC N05AB02"
     ],
     [
      "Vareniklin",
      "cid:170361",
      "ATC N07BA03"
     ],
     [
      "Biperiden",
      "cid:2381",
      "ATC N04AA02"
     ],
     [
      "Zopiklon",
      "cid:5735",
      "ATC N05CF01"
     ],
     [
      "Meprobamat",
      "cid:4064",
      "ATC N05BC01"
     ],
     [
      "Fenasetin",
      "cid:4754",
      "ATC N02BE03"
     ],
     [
      "Triazolam",
      "cid:5556",
      "ATC N05CD05"
     ],
     [
      "Lisdeksamfetamin",
      "cid:11597698",
      "ATC N06BA12"
     ],
     [
      "Metakualon",
      "cid:6292",
      "ATC N05CM01"
     ],
     [
      "Metoksifluran",
      "cid:4116",
      "ATC N02BG09"
     ],
     [
      "Maprotilin",
      "cid:4011",
      "ATC N06AA21"
     ],
     [
      "Flurazepam",
      "cid:3393",
      "ATC N05CD01"
     ],
     [
      "Amobarbital",
      "cid:2164",
      "ATC N05CA02"
     ],
     [
      "Barbital",
      "cid:2294",
      "ATC N05CA04"
     ],
     [
      "Klobazam",
      "cid:2789",
      "ATC N05BA09"
     ],
     [
      "Amisülpirid",
      "cid:2159",
      "ATC N05AL05"
     ],
     [
      "Fenetillin",
      "cid:19527",
      "ATC N06BA10"
     ],
     [
      "Riluzol",
      "cid:5070",
      "ATC N07XX02"
     ],
     [
      "Lurasidon",
      "cid:213046",
      "ATC N05AE05"
     ],
     [
      "Klorazepat",
      "cid:2809",
      "ATC N05BA05"
     ],
     [
      "Primidon",
      "cid:4909",
      "ATC N03AA03"
     ],
     [
      "Sülpirid",
      "cid:5355",
      "ATC N05AL01"
     ],
     [
      "Pimozid",
      "cid:16362",
      "ATC N05AG02"
     ],
     [
      "Sodyum salisilat",
      "cid:16760658",
      "ATC N02BA04"
     ],
     [
      "Kariprazin",
      "cid:11154555",
      "ATC N05AX15"
     ],
     [
      "Levomepromazin",
      "cid:72287",
      "ATC N05AA02"
     ],
     [
      "Perfenazin",
      "cid:4748",
      "ATC N05AB03"
     ],
     [
      "Suvoreksant",
      "cid:24965990",
      "ATC N05CJ01"
     ],
     [
      "Dekstropropoksifen",
      "cid:10100",
      "ATC N02AC04"
     ],
     [
      "Droperidol",
      "cid:3168",
      "ATC N05AD08"
     ],
     [
      "Zuklopentiksol",
      "cid:5311507",
      "ATC N05AF05"
     ],
     [
      "5-Hidroksitriptofan",
      "cid:439280",
      "ATC N06AX01"
     ],
     [
      "Brekspiprazol",
      "cid:11978813",
      "ATC N05AX16"
     ],
     [
      "Enfluran",
      "cid:3226",
      "ATC N01AB04"
     ],
     [
      "Trimipramin",
      "cid:5584",
      "ATC N06AA06"
     ],
     [
      "Sufentanil",
      "cid:41693",
      "ATC N01AH03"
     ],
     [
      "Proklorperazin",
      "cid:4917",
      "ATC N05AB04"
     ],
     [
      "Estazolam",
      "cid:3261",
      "ATC N05CD04"
     ],
     [
      "Milnasipran",
      "cid:65833",
      "ATC N06AX17"
     ],
     [
      "Desipramin",
      "cid:2995",
      "ATC N06AA01"
     ],
     [
      "Alfentanil",
      "cid:51263",
      "ATC N01AH02"
     ],
     [
      "Etizolam",
      "cid:3307",
      "ATC N05BA19"
     ],
     [
      "Desvenlafaksin",
      "cid:125017",
      "ATC N06AX23"
     ],
     [
      "Esketamin",
      "cid:182137",
      "ATC N01AX14"
     ],
     [
      "Mianserin",
      "cid:4184",
      "ATC N06AX03"
     ],
     [
      "Triheksifenidil",
      "cid:5572",
      "ATC N04AA01"
     ],
     [
      "Naratriptan",
      "cid:4440",
      "ATC N02CC02"
     ],
     [
      "Amoksapin",
      "cid:2170",
      "ATC N06AA17"
     ],
     [
      "Tiyoridazin",
      "cid:5452",
      "ATC N05AC02"
     ]
    ]
   },
   {
    "title": "P · Parazit ilaçları, böcek kovucular",
    "items": [
     [
      "DEET",
      "cid:4284",
      "ATC P03BX01"
     ],
     [
      "Levamizol",
      "cid:26879",
      "ATC P02CE01"
     ],
     [
      "Proguanil",
      "cid:4923",
      "ATC P01BB01"
     ],
     [
      "Triklabendazol",
      "cid:50248",
      "ATC P02BX04"
     ],
     [
      "Dietilkarbamazin",
      "cid:3052",
      "ATC P02CB02"
     ],
     [
      "Amodiakin",
      "cid:2165",
      "ATC P01BA06"
     ],
     [
      "Oksamnikin",
      "cid:4612",
      "ATC P02BA02"
     ],
     [
      "Diloksanid furoat",
      "cid:19529",
      "ATC P01AC01"
     ],
     [
      "Mepakrin",
      "cid:237",
      "ATC P01AX05"
     ],
     [
      "Benznidazol",
      "cid:31593",
      "ATC P01CA02"
     ]
    ]
   },
   {
    "title": "R · Solunum sistemi",
    "items": [
     [
      "Potasyum iyodür",
      "cid:4875",
      "ATC R05CA02"
     ],
     [
      "Siklizin",
      "cid:6726",
      "ATC R06AE03"
     ],
     [
      "Doksilamin",
      "cid:3162",
      "ATC R06AA09"
     ],
     [
      "İpratropium Bromür",
      "cid:657308",
      "ATC R01AX03"
     ],
     [
      "Klenbuterol",
      "cid:2783",
      "ATC R03AC14"
     ],
     [
      "Mesna",
      "cid:23662354",
      "ATC R05CB05"
     ],
     [
      "Aminofilin",
      "cid:9433",
      "ATC R03DA05"
     ],
     [
      "Ketotifen",
      "cid:3827",
      "ATC R06AX17"
     ],
     [
      "Fenilpropanolamin",
      "cid:4786",
      "ATC R01BA01"
     ],
     [
      "Benzonatat",
      "cid:7699",
      "ATC R05DB01"
     ],
     [
      "Nafazolin",
      "cid:4436",
      "ATC R01AA08"
     ],
     [
      "Tiotropium bromür",
      "cid:3086655",
      "ATC R03BB04"
     ],
     [
      "Mometason furoat",
      "cid:441336",
      "ATC R01AD09"
     ],
     [
      "Cyproheptadine alhavi 4",
      "cid:2913",
      "ATC R06AX02"
     ],
     [
      "Meklizin",
      "cid:4034",
      "ATC R06AE05"
     ],
     [
      "Azelastin",
      "cid:2267",
      "ATC R01AC03"
     ],
     [
      "Ebastin",
      "cid:3191",
      "ATC R06AX22"
     ]
    ]
   },
   {
    "title": "S · Duyu organları",
    "items": [
     [
      "Latanoprost",
      "cid:5311221",
      "ATC S01EE01"
     ],
     [
      "Tropikamid",
      "cid:5593",
      "ATC S01FA06"
     ]
    ]
   },
   {
    "title": "V · Çeşitli",
    "items": [
     [
      "Disprozyum",
      "cid:23912",
      "ATC V10AX03"
     ],
     [
      "Kükürt hekza florür",
      "cid:17358",
      "ATC V08DA05"
     ],
     [
      "Sekretin",
      "cid:16158474",
      "ATC V04CK01"
     ],
     [
      "Kolesistokinin",
      "cid:16129670",
      "ATC V04CK02"
     ],
     [
      "Tirotropin salgılattırıcı hormon",
      "cid:638678",
      "ATC V04CJ02"
     ],
     [
      "Fomepizol",
      "cid:3406",
      "ATC V03AB34"
     ]
    ]
   }
  ]
 }
];
  root.M3D = root.M3D || {};
  const lib = (root.M3D.LIBRARY = root.M3D.LIBRARY || []);
  for (const cat of EXT) {
    let target = lib.find((c) => c.id === cat.id);
    if (!target) lib.push((target = { id: cat.id, title: cat.title, groups: [] }));
    for (const g of cat.groups) {
      const same = target.groups.find((x) => x.title === g.title);
      if (same) same.items.push(...g.items);
      else target.groups.push(g);
    }
  }
  const ORDER = ['organik', 'biyokimya', 'dogal', 'gida', 'tarim', 'ilac', 'atc', 'makro'];
  lib.sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));
  if (typeof module !== 'undefined' && module.exports) module.exports = { EXT };
})(typeof window !== 'undefined' ? window : globalThis);
