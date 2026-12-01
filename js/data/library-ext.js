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
      "Sülfametoksazol",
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
      "Sülfasalazin",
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
      "Prusya mavisi",
      "cid:2724251"
     ],
     [
      "Carmine",
      "cid:14950"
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
      "Auramin O",
      "cid:17170"
     ],
     [
      "Briliant green",
      "cid:12449"
     ],
     [
      "Nötral kırmızı",
      "cid:11105"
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
 },
 {
  "id": "organik",
  "title": "Organik Kimya",
  "groups": [
   {
    "title": "Alkoller, fenoller ve eterler (genişletilmiş)",
    "items": [
     [
      "Alil fenil eter",
      "cid:74458"
     ],
     [
      "Arteeter",
      "cid:3000469"
     ],
     [
      "Benzhidrol",
      "cid:7037"
     ],
     [
      "(1,1'-bifenil)-2,2'-Diol",
      "cid:15731"
     ],
     [
      "Binol",
      "cid:11762"
     ],
     [
      "Bisfenol C",
      "cid:6620"
     ],
     [
      "Bisfenol E",
      "cid:608116"
     ],
     [
      "2-Buten-1-ol",
      "cid:20024"
     ],
     [
      "2-Buten-1,4-diol",
      "cid:8065"
     ],
     [
      "2-Buten-1,4-diol, (2Z)-",
      "cid:643790"
     ],
     [
      "1,2-Bütanediol",
      "cid:11429"
     ],
     [
      "1,2,4-Bütanetriol",
      "cid:18302"
     ],
     [
      "Bütil glisidil eter",
      "cid:17049"
     ],
     [
      "3-Bütin-1-OL",
      "cid:13566"
     ],
     [
      "CP-55940",
      "cid:104895"
     ],
     [
      "Deksanabinol",
      "cid:107778"
     ],
     [
      "Desil glukozit",
      "cid:62142"
     ],
     [
      "Di-tert-bütil peroksit",
      "cid:8033"
     ],
     [
      "2,6-Di-tert-bütilfenol",
      "cid:31405"
     ],
     [
      "Dibenzo-P-dioksin",
      "cid:9216"
     ],
     [
      "Dibutil eter",
      "cid:8909"
     ],
     [
      "3,4-Didehidroretinol",
      "cid:6436043"
     ],
     [
      "Dietilen glikol diglisidil eter",
      "cid:351024"
     ],
     [
      "1,3-Difenilizobenzofuran",
      "cid:21649"
     ],
     [
      "1,3-Dihidroizobenzofuran",
      "cid:10327"
     ],
     [
      "Dimetil izosorbid",
      "cid:62990"
     ],
     [
      "3,3-Dimetil-1-bütanol",
      "cid:12233"
     ],
     [
      "Dimetildioksiran",
      "cid:115197"
     ],
     [
      "1,2-Dioksan",
      "cid:138570"
     ],
     [
      "1,2-Dioksin",
      "cid:15559065"
     ],
     [
      "Dioksiran",
      "cid:449520"
     ],
     [
      "Dipenteritritol",
      "cid:31352"
     ],
     [
      "1,12-Dodekanediol",
      "cid:79758"
     ],
     [
      "Dodesil β-D-glukopiranozit",
      "cid:93321"
     ],
     [
      "Döteryumlanmış metanol",
      "cid:71568"
     ],
     [
      "Eldekalsitol",
      "cid:6918141"
     ],
     [
      "1,2-Epoksibutan",
      "cid:7834"
     ],
     [
      "1-(2,3-epoksipropoksi)-2,2-Bis((2,3-epoksipropoksi)metil)bütan",
      "cid:103015"
     ],
     [
      "Eter, metil pentil",
      "cid:69412"
     ],
     [
      "Etil bütil eter",
      "cid:12355"
     ],
     [
      "Etil propil eter",
      "cid:12340"
     ],
     [
      "Etil vinil eter",
      "cid:8023"
     ],
     [
      "Etilen glikol dietil eter",
      "cid:12375"
     ],
     [
      "Etilestrenol",
      "cid:13765"
     ],
     [
      "2-Etilheksil glisidil eter",
      "cid:17162"
     ],
     [
      "1-Etinilsikloheksanol",
      "cid:6525"
     ],
     [
      "Fenil glisidil eter",
      "cid:31217"
     ],
     [
      "4,4'-(1-Feniletiliden)bisfenol",
      "cid:623849"
     ],
     [
      "1-Fenilmetanediol",
      "cid:427890"
     ],
     [
      "Fitantriol",
      "cid:3018525"
     ],
     [
      "Galaksolid",
      "cid:91497"
     ],
     [
      "Glikol monopropil eter",
      "cid:17756"
     ],
     [
      "(2H4)tetrahidro(2H4)furan",
      "cid:80290"
     ],
     [
      "2,5-Heksanediol",
      "cid:18049"
     ],
     [
      "1,6-Heksanediol diglisidil eter",
      "cid:85960"
     ],
     [
      "1,2,6-Heksanetriol",
      "cid:7823"
     ],
     [
      "Heksestrol",
      "cid:192197"
     ],
     [
      "1,7-Heptanediol",
      "cid:12381"
     ],
     [
      "4-Hidroksibifenil",
      "cid:7103"
     ],
     [
      "1-Hidroksifenantren",
      "cid:98490"
     ],
     [
      "Hidroperoksid, etil",
      "cid:62472"
     ],
     [
      "HU 210",
      "cid:9821569"
     ],
     [
      "İzononanol",
      "cid:17072"
     ],
     [
      "P-izopropenilfenol",
      "cid:584247"
     ],
     [
      "Jvh 133",
      "cid:6918505"
     ],
     [
      "15-Krovn-5",
      "cid:36336"
     ],
     [
      "Menadiol",
      "cid:10209"
     ],
     [
      "3-Metil-1-pentin-3-ol",
      "cid:6494"
     ],
     [
      "2-Metil-3-bütin-2-ol",
      "cid:8258"
     ],
     [
      "1-Metilsikloheksanol",
      "cid:11550"
     ],
     [
      "Metoksimetanol",
      "cid:62540"
     ],
     [
      "2-Metoksipropan",
      "cid:11721"
     ],
     [
      "2-Metoksipropen",
      "cid:8300"
     ],
     [
      "Neopentil glikol diglisidil eter",
      "cid:28594"
     ],
     [
      "1,9-Nonanediol",
      "cid:19835"
     ],
     [
      "Oksepan",
      "cid:11618"
     ],
     [
      "Oksepin",
      "cid:6451477"
     ],
     [
      "Oksiranol",
      "cid:12741293"
     ],
     [
      "1,8-Oktanediol",
      "cid:69420"
     ],
     [
      "1,2-Oktanediol",
      "cid:14231"
     ],
     [
      "4-Oktanol",
      "cid:11515"
     ],
     [
      "Ortoformik asit",
      "cid:5231666"
     ],
     [
      "1,2-Pentanediol",
      "cid:93000"
     ],
     [
      "1,5-Pentanediol",
      "cid:8105"
     ],
     [
      "2,4-Pentanediol",
      "cid:12262"
     ],
     [
      "Piran",
      "cid:186148"
     ],
     [
      "4H-Piran",
      "cid:136135"
     ],
     [
      "Pirilyum",
      "cid:9548819"
     ],
     [
      "Pregnanetriol",
      "cid:101967"
     ],
     [
      "Prenderol",
      "cid:8284"
     ],
     [
      "1-Propen-2-ol",
      "cid:141483"
     ],
     [
      "(3S)-2-(1,2-Dihidroksietil)oksolan-3,4-diol",
      "cid:103023"
     ],
     [
      "1,4-Sikloheksanediol",
      "cid:11162"
     ],
     [
      "Sikloheksanemetanol",
      "cid:7507"
     ],
     [
      "Sikloheksil hidroperoksid",
      "cid:69835"
     ],
     [
      "Sikloheptanol",
      "cid:10399"
     ],
     [
      "Siklooktanol",
      "cid:12766"
     ],
     [
      "Siklopentil metil eter",
      "cid:138539"
     ],
     [
      "Siklopropanemetanol",
      "cid:75644"
     ],
     [
      "Siklopropanol",
      "cid:123361"
     ],
     [
      "2,2,4,4-Tetrametilsiklobutan-1,3-diol",
      "cid:76382"
     ],
     [
      "1,4,7,10-Tetraoksasiklododekan",
      "cid:9269"
     ],
     [
      "2,4,6-Tri-tert-bütilfenol",
      "cid:12902"
     ],
     [
      "Trietil ortoasetat",
      "cid:66221"
     ],
     [
      "Trietilen glikol monobutil eter",
      "cid:8923"
     ],
     [
      "Trifenilkarbinol",
      "cid:6457"
     ],
     [
      "Triglisidilgliserol",
      "cid:25795"
     ],
     [
      "Trimetil ortoasetat",
      "cid:15050"
     ],
     [
      "Trimetil ortoformat",
      "cid:9005"
     ],
     [
      "2,2,4-Trimetil-1,3-pentanediol",
      "cid:8946"
     ],
     [
      "Trimetiloletan",
      "cid:6502"
     ],
     [
      "1,2,4-Trioksan",
      "cid:21584057"
     ],
     [
      "1,1,1-Tris(4-hidroksifenil)etan",
      "cid:93118"
     ],
     [
      "Vinil izobutil eter",
      "cid:7992"
     ]
    ]
   },
   {
    "title": "Azotlu bileşikler (genişletilmiş) (A–D)",
    "items": [
     [
      "Abirateron asetat",
      "cid:9821849"
     ],
     [
      "Adifenin",
      "cid:2031"
     ],
     [
      "Adrenochrome",
      "cid:5898"
     ],
     [
      "Aktarit",
      "cid:2018"
     ],
     [
      "Aldoksim",
      "cid:7863"
     ],
     [
      "Amdoksovir",
      "cid:124088"
     ],
     [
      "Amelid",
      "cid:12584"
     ],
     [
      "Amelin",
      "cid:135408770"
     ],
     [
      "Amil nitrat",
      "cid:61250"
     ],
     [
      "3-Amino-1-propanol",
      "cid:9086"
     ],
     [
      "4-Amino-2,2,6,6-tetrametilpiperidin",
      "cid:37524"
     ],
     [
      "1-Aminoantrakinon",
      "cid:6710"
     ],
     [
      "2-Aminoantrakinon",
      "cid:8341"
     ],
     [
      "1-Aminoantrasen",
      "cid:11885"
     ],
     [
      "2-Aminobenzofenon",
      "cid:76080"
     ],
     [
      "3-(2-aminoetil)-1H-İndol-5,7-diol",
      "cid:35781"
     ],
     [
      "Aminoetilpiperazin",
      "cid:8795"
     ],
     [
      "2-Aminoheptan",
      "cid:5603"
     ],
     [
      "(+-)-1-Aminoindan",
      "cid:123445"
     ],
     [
      "4-(Aminometil)benzoik asit",
      "cid:65526"
     ],
     [
      "5-Aminopentan-1-ol",
      "cid:75634"
     ],
     [
      "3-Aminopiridin",
      "cid:10009"
     ],
     [
      "Aminorex",
      "cid:16630"
     ],
     [
      "2-Aminotereftalik asit",
      "cid:2724822"
     ],
     [
      "Aminotetrazol",
      "cid:20467"
     ],
     [
      "11-Aminundekanoik asit",
      "cid:17083"
     ],
     [
      "Amonafid",
      "cid:50515"
     ],
     [
      "Aprobarbital",
      "cid:6464"
     ],
     [
      "N-(2-Asetamido)iminodiasetik asit",
      "cid:117765"
     ],
     [
      "Asetaminosalol",
      "cid:1984"
     ],
     [
      "Asetil nitrat",
      "cid:11557"
     ],
     [
      "N-Asetil-L-karnozin",
      "cid:9903482"
     ],
     [
      "N-Asetilaktosamin",
      "cid:439271"
     ],
     [
      "6-Asetilmorfin",
      "cid:5462507"
     ],
     [
      "N-Asetilmuramil-L-alanil-D-izoglutamin",
      "cid:11620162"
     ],
     [
      "Asetoasetamit",
      "cid:80077"
     ],
     [
      "Asetoasetanilid",
      "cid:7592"
     ],
     [
      "Asetoguanamin",
      "cid:10949"
     ],
     [
      "N-Asetoksi-N-asetil-2-aminofluoren",
      "cid:22469"
     ],
     [
      "Asetonitril, okso-",
      "cid:3843063"
     ],
     [
      "Azepan",
      "cid:8119"
     ],
     [
      "Azidobenzen",
      "cid:69319"
     ],
     [
      "Azilsartan",
      "cid:135415867"
     ],
     [
      "4,4-Azobis(4-siyanovalerik asit)",
      "cid:92938"
     ],
     [
      "1,1'-Azobis(sikloheksanekarbonitril)",
      "cid:74978"
     ],
     [
      "Azokan",
      "cid:14276"
     ],
     [
      "Azoksibenzen",
      "cid:10316"
     ],
     [
      "Azometin",
      "cid:123139"
     ],
     [
      "Bardoksolon metil",
      "cid:400769"
     ],
     [
      "Barnidipin",
      "cid:443869"
     ],
     [
      "Belotekan",
      "cid:6456014"
     ],
     [
      "Bendazak",
      "cid:2313"
     ],
     [
      "Bensiklan",
      "cid:2312"
     ],
     [
      "1,3-Benzenedimetanamin",
      "cid:15133"
     ],
     [
      "Benzfetamin",
      "cid:5311017"
     ],
     [
      "Benzil karbamat",
      "cid:12136"
     ],
     [
      "2,1-Benzizoksazol",
      "cid:67498"
     ],
     [
      "Benzofenon imin",
      "cid:136809"
     ],
     [
      "Benzoguanamin",
      "cid:7064"
     ],
     [
      "Betazol",
      "cid:7741"
     ],
     [
      "Bevantolol",
      "cid:2372"
     ],
     [
      "Bibp 3226",
      "cid:5311023"
     ],
     [
      "2-(4-bifenilil)-5-(4-tert-bütilfenil)-1,3,4-Oksadiazol",
      "cid:84782"
     ],
     [
      "2,2'-Bikinolin",
      "cid:8412"
     ],
     [
      "2,2'-Bipirimidin",
      "cid:123444"
     ],
     [
      "1,3-Bis(1-izosiyanato-1-metiletil)benzen",
      "cid:17719"
     ],
     [
      "1,3-Bis(aminometil)sikloheksan",
      "cid:17406"
     ],
     [
      "Bis(p-(dimetilamino)fenil)metan",
      "cid:7567"
     ],
     [
      "Bopindolol",
      "cid:44112"
     ],
     [
      "Budipin",
      "cid:68778"
     ],
     [
      "Bufuralol",
      "cid:71733"
     ],
     [
      "Bunazosin",
      "cid:2472"
     ],
     [
      "Butobarbital",
      "cid:6473"
     ],
     [
      "Butoksamin",
      "cid:134495"
     ],
     [
      "Butroksidim",
      "cid:135405255"
     ],
     [
      "Bütabarbital",
      "cid:2479"
     ],
     [
      "Bütil 4-aminobenzoat",
      "cid:2482"
     ],
     [
      "Bütil izosiyanat",
      "cid:8110"
     ],
     [
      "tert-Bütil izosiyanid",
      "cid:23577"
     ],
     [
      "tert-Bütil nitrit",
      "cid:10906"
     ],
     [
      "Bütil nitrit",
      "cid:10996"
     ],
     [
      "1-Bütil-3-metilimidazolyum",
      "cid:2734162"
     ],
     [
      "2-tert-Bütilpiridin",
      "cid:138630"
     ],
     [
      "C.I. 37505",
      "cid:66719"
     ],
     [
      "C.I. pigment orang 43",
      "cid:78141"
     ],
     [
      "Cocaethylene",
      "cid:644006"
     ],
     [
      "Darusentan",
      "cid:177236"
     ],
     [
      "Dehidroabietilamin",
      "cid:62034"
     ],
     [
      "Dekahidroizokinolin",
      "cid:97812"
     ],
     [
      "Dekametonyum",
      "cid:2968"
     ],
     [
      "Detomidin",
      "cid:56032"
     ],
     [
      "Devazepid",
      "cid:443375"
     ],
     [
      "2,6-Di-tert-bütilpiridin",
      "cid:68510"
     ],
     [
      "N,N-Di(2H3)metil(2H)formamit",
      "cid:78225"
     ],
     [
      "1,3-Diamino-2-propanol",
      "cid:61157"
     ],
     [
      "2,4-Diaminoazobenzen",
      "cid:10317"
     ],
     [
      "4,4'-Diaminodifenil eter",
      "cid:7579"
     ],
     [
      "4,4'-Diaminodisikloheksilmetan",
      "cid:15660"
     ],
     [
      "2,4-Diaminofenol",
      "cid:7266"
     ],
     [
      "Diaminomaleonitril",
      "cid:2723951"
     ],
     [
      "1,8-Diaminonaftalen",
      "cid:68067"
     ],
     [
      "2,6-Diaminopiridin",
      "cid:8861"
     ],
     [
      "1,4-Diaminosikloheksan",
      "cid:18374"
     ],
     [
      "1,2-Diaminosikloheksan, trans-",
      "cid:43806"
     ],
     [
      "2,5-Diaminotoluen",
      "cid:7252"
     ],
     [
      "3,4-Diaminotoluen",
      "cid:10332"
     ],
     [
      "1,5-Diazabisiklo(4.3.0)non-5-en",
      "cid:76349"
     ],
     [
      "1,8-Diazabisiklo(5.4.0)undek-7-en",
      "cid:81184"
     ],
     [
      "Diaziridin",
      "cid:5059686"
     ],
     [
      "Diazoaminobenzen",
      "cid:8689"
     ],
     [
      "1,1'-(Diazometilen)bis(benzen)",
      "cid:61230"
     ],
     [
      "Dibenz(b,f)azepin",
      "cid:9212"
     ],
     [
      "Dietil azodikarboksilat",
      "cid:5462977"
     ],
     [
      "N,N-Dietil-1,3-propanediamin",
      "cid:61011"
     ],
     [
      "Dietilformamit",
      "cid:12051"
     ],
     [
      "Dietilhidroksilamin",
      "cid:19463"
     ],
     [
      "Dietilmetilamin",
      "cid:12022"
     ],
     [
      "Difenidol",
      "cid:3055"
     ],
     [
      "1,5-Difenilkarbazon",
      "cid:10860"
     ],
     [
      "Difenilpiralin",
      "cid:3103"
     ],
     [
      "2,3-Dihidro-1H-benzimidazol",
      "cid:15745046"
     ],
     [
      "2,4-Dihidroksi-7-metoksi-1,4-benzoksazin-3-on",
      "cid:2358"
     ],
     [
      "2,8-Dihidroksiadenin",
      "cid:92268"
     ],
     [
      "3,5-Dihidroksifenilglizin",
      "cid:108001"
     ],
     [
      "Diizobutilamin",
      "cid:8085"
     ],
     [
      "Diizopropil azodikarboksilat",
      "cid:5363146"
     ],
     [
      "2-Diizopropilaminoetanol",
      "cid:7313"
     ],
     [
      "Diizopropilanilin",
      "cid:32484"
     ],
     [
      "Diizopropilkarbodiimit",
      "cid:12734"
     ],
     [
      "1,3-Diizosiyanatobenzen",
      "cid:31262"
     ],
     [
      "Diklonin",
      "cid:3180"
     ],
     [
      "Dimepranol",
      "cid:37511"
     ],
     [
      "Dimetadion",
      "cid:3081"
     ],
     [
      "Dimetil pimelimidat",
      "cid:65403"
     ],
     [
      "N,N-Dimetil-1,3-propanediamin",
      "cid:7993"
     ],
     [
      "1,3-Dimetil-2-imidazolidinon",
      "cid:6661"
     ],
     [
      "N-(1,1-Dimetil-3-oksobutil)akrilamit",
      "cid:17888"
     ],
     [
      "3-(dimetilamino)-1-Propanol",
      "cid:76646"
     ],
     [
      "1-(6-(dimetilamino)-2-Naftalenil)-1-dodekanon",
      "cid:104983"
     ],
     [
      "2-(Dimetilamino)etil akrilat",
      "cid:17111"
     ],
     [
      "2-(2-(Dimetilamino)etoksi)etanol",
      "cid:74348"
     ],
     [
      "4-(Dimetilamino)sinamaldehid",
      "cid:5284506"
     ],
     [
      "2,5-Dimetilanilin",
      "cid:7259"
     ],
     [
      "3,5-Dimetilanilin",
      "cid:7949"
     ],
     [
      "3,4-Dimetilanilin",
      "cid:7248"
     ],
     [
      "Dimetildialilamonyum",
      "cid:33287"
     ],
     [
      "Dimetildiazen",
      "cid:10421"
     ],
     [
      "N(2)-Dimetilguanin",
      "cid:135418794"
     ],
     [
      "Dimetilhidantoin",
      "cid:6491"
     ],
     [
      "N,O-Dimetilhidroksilamin",
      "cid:14232"
     ],
     [
      "1,4-Dimetilpiperazin",
      "cid:7818"
     ],
     [
      "N,N-Dimetilsikloheksilamin",
      "cid:7415"
     ],
     [
      "2,5-Dimetoksi-4-metilamfetamin",
      "cid:85875"
     ],
     [
      "2,4-Dinitroanilin",
      "cid:7321"
     ],
     [
      "1,4-Dinitrobenzen",
      "cid:7492"
     ],
     [
      "3,5-Dinitrobenzoik asit",
      "cid:7433"
     ],
     [
      "6,7-Dinitrokinoksalin-2,3-dion",
      "cid:3140"
     ],
     [
      "Dinitrosopentametilenetetramin",
      "cid:7549"
     ],
     [
      "Dipipanon",
      "cid:13331"
     ],
     [
      "2,2'-Dipiridilamin",
      "cid:14547"
     ],
     [
      "Diprenorfin",
      "cid:443408"
     ]
    ]
   },
   {
    "title": "Azotlu bileşikler (genişletilmiş) (D–M)",
    "items": [
     [
      "1,4-Disiyanobenzen",
      "cid:12172"
     ],
     [
      "Dizosilpin",
      "cid:180081"
     ],
     [
      "DL-γ-Karboksiglutamik asit",
      "cid:40772"
     ],
     [
      "Drotaverin",
      "cid:1712095"
     ],
     [
      "Edoksudin",
      "cid:66377"
     ],
     [
      "Efaproksiral",
      "cid:122335"
     ],
     [
      "Efaroksan",
      "cid:72016"
     ],
     [
      "Elsamitrusin",
      "cid:5362259"
     ],
     [
      "Endomorfin 1",
      "cid:5311080"
     ],
     [
      "Enzastaurin",
      "cid:176167"
     ],
     [
      "Epirizol",
      "cid:3242"
     ],
     [
      "Epristerid",
      "cid:68741"
     ],
     [
      "Ergolin",
      "cid:6857537"
     ],
     [
      "Eslikarbazepin asetat",
      "cid:179344"
     ],
     [
      "Esreboksetin",
      "cid:65856"
     ],
     [
      "Etanimin",
      "cid:140746"
     ],
     [
      "Etil diazoasetat",
      "cid:12192"
     ],
     [
      "N-Etil karbazol",
      "cid:6836"
     ],
     [
      "Etil nitrat",
      "cid:12259"
     ],
     [
      "Etil nitrit",
      "cid:8026"
     ],
     [
      "Etil siyanoasetat",
      "cid:7764"
     ],
     [
      "2-Etilanilin",
      "cid:11357"
     ],
     [
      "Etilen glikol dinitrat",
      "cid:40818"
     ],
     [
      "Etilenediaminediasetik asit",
      "cid:61975"
     ],
     [
      "2-Etilheksilamin",
      "cid:7719"
     ],
     [
      "Etilmorfolin",
      "cid:7525"
     ],
     [
      "5-Etinil-2'-deoksiuridin",
      "cid:472172"
     ],
     [
      "Etonitazen",
      "cid:13493"
     ],
     [
      "Etorfin",
      "cid:644209"
     ],
     [
      "Etotoin",
      "cid:3292"
     ],
     [
      "(+)-Femoksetin",
      "cid:3012003"
     ],
     [
      "Fendimetrazin",
      "cid:30487"
     ],
     [
      "Fenilbiguanid",
      "cid:4780"
     ],
     [
      "N-Fenilhidroksilamin",
      "cid:7518"
     ],
     [
      "FG-7142",
      "cid:4375"
     ],
     [
      "(+-)-Foledrin",
      "cid:4655"
     ],
     [
      "Folkodin",
      "cid:5311356"
     ],
     [
      "N-Formilmorfolin",
      "cid:20417"
     ],
     [
      "Frovatriptan",
      "cid:77992"
     ],
     [
      "Ftalonitril",
      "cid:7042"
     ],
     [
      "Furazolidon",
      "cid:3435"
     ],
     [
      "Furfurilamin",
      "cid:3438"
     ],
     [
      "Furoksan",
      "cid:5325374"
     ],
     [
      "Givinostat",
      "cid:9804992"
     ],
     [
      "Glasdegib",
      "cid:25166913"
     ],
     [
      "Glisidamit",
      "cid:91550"
     ],
     [
      "Glitukan:G68436TJ",
      "cid:123802"
     ],
     [
      "β-D-Glukopiranuronamit",
      "cid:636367"
     ],
     [
      "Glutaronitril",
      "cid:10994"
     ],
     [
      "5'-Guanidinonaltrindol",
      "cid:9826034"
     ],
     [
      "Guanilurea",
      "cid:8859"
     ],
     [
      "2(1H)-Pirimidinon, tetrahidro-1,3-dimetil-",
      "cid:81646"
     ],
     [
      "Hantzsk ester",
      "cid:70849"
     ],
     [
      "Heksakis(metoksimetil)melamin",
      "cid:62479"
     ],
     [
      "Heksanamit",
      "cid:12332"
     ],
     [
      "Heksanenitril",
      "cid:12352"
     ],
     [
      "1,7-Heptanediamin",
      "cid:69533"
     ],
     [
      "Hidrazobenzen",
      "cid:31222"
     ],
     [
      "Hidrojen izosiyanür",
      "cid:6432654"
     ],
     [
      "2-Hidroksi benzimidazol",
      "cid:11985"
     ],
     [
      "7-Hidroksi-2-(di-N-propilamino)tetralin",
      "cid:1219"
     ],
     [
      "Hidroksiasetilaminofluoren",
      "cid:5896"
     ],
     [
      "Hidroksiasetonitril",
      "cid:7857"
     ],
     [
      "N-Hidroksiftalimit",
      "cid:10665"
     ],
     [
      "6-Hidroksimelatonin",
      "cid:1864"
     ],
     [
      "(Hidroksimetil)urea",
      "cid:13842"
     ],
     [
      "4-Hidroksipiridin",
      "cid:12290"
     ],
     [
      "Hipuzin",
      "cid:10922432"
     ],
     [
      "Hoat",
      "cid:181649"
     ],
     [
      "İndobufen",
      "cid:107641"
     ],
     [
      "İndolizidin",
      "cid:26136"
     ],
     [
      "İptakopan",
      "cid:90467622"
     ],
     [
      "İsatoik anhidrit",
      "cid:8359"
     ],
     [
      "İsilin",
      "cid:161930"
     ],
     [
      "İstradefilin",
      "cid:5311037"
     ],
     [
      "İzobutironitril",
      "cid:6559"
     ],
     [
      "İzoforon diamin",
      "cid:17857"
     ],
     [
      "İzoftalonitril",
      "cid:12276"
     ],
     [
      "İzoksazolidin",
      "cid:136333"
     ],
     [
      "N-İzopropil-N'-fenil-p-fenilenediamin",
      "cid:7573"
     ],
     [
      "İzoserin",
      "cid:11267"
     ],
     [
      "İzositozin",
      "cid:66950"
     ],
     [
      "2-İzosiyanatoetil metakrilat",
      "cid:35409"
     ],
     [
      "4-(4-karbamimidoilstiril)-3-Hidroksibenzimidamit",
      "cid:3654"
     ],
     [
      "Karbamol",
      "cid:8827"
     ],
     [
      "Karbanilid",
      "cid:7595"
     ],
     [
      "5-Karboksamidotriptamin",
      "cid:1809"
     ],
     [
      "5-Karboksisitozin",
      "cid:77213"
     ],
     [
      "Karfentanil",
      "cid:62156"
     ],
     [
      "Karubisin",
      "cid:443831"
     ],
     [
      "Kgs 21680",
      "cid:3086599"
     ],
     [
      "Kinaprilat",
      "cid:107994"
     ],
     [
      "4H-Kinolizin",
      "cid:9548687"
     ],
     [
      "Korin",
      "cid:6438343"
     ],
     [
      "Korol",
      "cid:6857582"
     ],
     [
      "Krenolanib",
      "cid:10366136"
     ],
     [
      "2,2,2-Kriptand",
      "cid:72801"
     ],
     [
      "Kristal violet lakton",
      "cid:73773"
     ],
     [
      "(+)-Kromakalim",
      "cid:71191"
     ],
     [
      "Krotononitril",
      "cid:637921"
     ],
     [
      "Ksimelegatran",
      "cid:448042"
     ],
     [
      "KT 5720",
      "cid:454202"
     ],
     [
      "Kuöozin",
      "cid:135540987"
     ],
     [
      "Laktamit",
      "cid:94220"
     ],
     [
      "Laninamivir",
      "cid:502272"
     ],
     [
      "Latrepirdin",
      "cid:197033"
     ],
     [
      "Laurolaktam",
      "cid:13690"
     ],
     [
      "Lestaurtinib",
      "cid:126565"
     ],
     [
      "Levobetaksolol",
      "cid:60657"
     ],
     [
      "Levometadil asetat",
      "cid:15130"
     ],
     [
      "Linopirdin",
      "cid:3932"
     ],
     [
      "L-Lizin, N6-(aminoiminometil)-",
      "cid:3626"
     ],
     [
      "Lizofilin",
      "cid:501254"
     ],
     [
      "Luminespib",
      "cid:135539077"
     ],
     [
      "Lurtotekan",
      "cid:60956"
     ],
     [
      "Luzindol",
      "cid:122162"
     ],
     [
      "Maleamik asit",
      "cid:5280451"
     ],
     [
      "Malononitril, benziliden-",
      "cid:17608"
     ],
     [
      "Mavacamten",
      "cid:117761397"
     ],
     [
      "Mefedron",
      "cid:45266826"
     ],
     [
      "Melem",
      "cid:73919"
     ],
     [
      "Menogaril",
      "cid:5288818"
     ],
     [
      "Mepindolol",
      "cid:71698"
     ],
     [
      "Metadil asetat",
      "cid:10517"
     ],
     [
      "Metanediamin",
      "cid:75408"
     ],
     [
      "Metanediamin, N,N,N',N'-tetrametil-",
      "cid:5829"
     ],
     [
      "Metantelin",
      "cid:4097"
     ],
     [
      "Metastat",
      "cid:54678924"
     ],
     [
      "Metil izosiyanid",
      "cid:11646"
     ],
     [
      "Metil morfolin oksit",
      "cid:82029"
     ],
     [
      "Metil nitrit",
      "cid:12231"
     ],
     [
      "Metil siyanoasetat",
      "cid:7747"
     ],
     [
      "7-Metil-1,5,7-triazabisiklo[4.4.0]dek-5-en",
      "cid:123583"
     ],
     [
      "6-Metil-2-etil-3-hidroksipiridin",
      "cid:114681"
     ],
     [
      "2-Metil-2-nitrosopropan",
      "cid:23272"
     ],
     [
      "1-Metil-4-piperidon",
      "cid:74049"
     ],
     [
      "2-Metil-5-HT",
      "cid:1574"
     ],
     [
      "N-Metil-N-aliltriptamin",
      "cid:155907915"
     ],
     [
      "2-Metilaziridin",
      "cid:6377"
     ],
     [
      "Metilazoksimetanol asetat",
      "cid:5363199"
     ],
     [
      "Metildietanolamin",
      "cid:7767"
     ],
     [
      "Metilenedioksietamfetamin",
      "cid:105039"
     ],
     [
      "N-Metilformanilid",
      "cid:66737"
     ],
     [
      "7-Metilguanozin",
      "cid:135445750"
     ],
     [
      "Metilhidroksilamin",
      "cid:11647"
     ],
     [
      "2-Metilimidazolin",
      "cid:10798"
     ],
     [
      "N-Metiliminodiasetik asit",
      "cid:20441"
     ],
     [
      "N-Metilmaleimit",
      "cid:70261"
     ],
     [
      "2-Metilpentanediamin",
      "cid:85862"
     ],
     [
      "N-Metilpiridinyum",
      "cid:13597"
     ],
     [
      "N-Metilsikloheksilamin",
      "cid:7514"
     ],
     [
      "6-Metilurasil",
      "cid:12283"
     ],
     [
      "3-Metoksianilin",
      "cid:10824"
     ],
     [
      "4-Metoksibenzilamin",
      "cid:75452"
     ],
     [
      "5-Metoksiuridin",
      "cid:1265899"
     ],
     [
      "Metomidat",
      "cid:21474"
     ],
     [
      "Migalastat",
      "cid:176077"
     ],
     [
      "Minaprin",
      "cid:4199"
     ],
     [
      "Miristamin oksit",
      "cid:18739"
     ],
     [
      "Mitiglinid",
      "cid:121891"
     ],
     [
      "Mivazerol",
      "cid:60784"
     ]
    ]
   },
   {
    "title": "Azotlu bileşikler (genişletilmiş) (M–Z)",
    "items": [
     [
      "MK 1775",
      "cid:24856436"
     ],
     [
      "Moksaverin",
      "cid:70882"
     ],
     [
      "Momelotinib",
      "cid:25062766"
     ],
     [
      "Monometilpropion",
      "cid:1576"
     ],
     [
      "Morfinan",
      "cid:6857497"
     ],
     [
      "Muraglitazar",
      "cid:206044"
     ],
     [
      "N,N,N',N'-Tetrakis(2-piridilmetil)etilenediamin",
      "cid:5519"
     ],
     [
      "N,N'-Di-sec-bütil-p-fenilenediamin",
      "cid:7589"
     ],
     [
      "N,N'-Dimetiletilenediamin",
      "cid:8070"
     ],
     [
      "N,N'''-1,10-Dekanediilbis(guanidin)",
      "cid:66977"
     ],
     [
      "N2,N2-Dimetilguanozin",
      "cid:135501639"
     ],
     [
      "N4-Asetilsitidin",
      "cid:107461"
     ],
     [
      "N6-Siklopentiladenozin",
      "cid:657378"
     ],
     [
      "Nafoksidin",
      "cid:4416"
     ],
     [
      "Naftopidil",
      "cid:4418"
     ],
     [
      "Naltrindol",
      "cid:5497186"
     ],
     [
      "Nanofin",
      "cid:68843"
     ],
     [
      "Nefirasetam",
      "cid:71157"
     ],
     [
      "Neka",
      "cid:448222"
     ],
     [
      "Neopentilamin",
      "cid:79882"
     ],
     [
      "Netarsudil",
      "cid:66599893"
     ],
     [
      "Nikomorfin",
      "cid:5362460"
     ],
     [
      "Nilidrin",
      "cid:4567"
     ],
     [
      "Nitramin",
      "cid:10178"
     ],
     [
      "4-Nitro-1,1'-bifenil",
      "cid:7114"
     ],
     [
      "2-Nitroanilin",
      "cid:6946"
     ],
     [
      "2-Nitroanizol",
      "cid:7048"
     ],
     [
      "2-Nitrobenzaldehid",
      "cid:11101"
     ],
     [
      "3-Nitrobenzil alkol",
      "cid:69267"
     ],
     [
      "3-Nitrobenzoik asit",
      "cid:8497"
     ],
     [
      "Nitroeten",
      "cid:77197"
     ],
     [
      "Nitrofenilgalaktosides",
      "cid:96647"
     ],
     [
      "2-Nitrofluoren",
      "cid:11831"
     ],
     [
      "Nitroguanidin",
      "cid:86287517"
     ],
     [
      "3-(Nitroksimetil)fenil 2-asetoksibenzoat",
      "cid:119032"
     ],
     [
      "1-Nitroso-2-naftol",
      "cid:8580"
     ],
     [
      "N-Nitrosodietilamin",
      "cid:5921"
     ],
     [
      "N-Nitrosonornikotin",
      "cid:12613538"
     ],
     [
      "N-Nitrosopiperidin",
      "cid:7526"
     ],
     [
      "β-Nitrostiren",
      "cid:7626"
     ],
     [
      "Nizoksetin",
      "cid:4500"
     ],
     [
      "Norbinaltorfimin",
      "cid:5480230"
     ],
     [
      "Norfenefrin",
      "cid:4538"
     ],
     [
      "(-)-Norkokain",
      "cid:644007"
     ],
     [
      "Norverapamil",
      "cid:104972"
     ],
     [
      "Oksalik asit, dihidrazid",
      "cid:13826"
     ],
     [
      "N-Oksalilglizin",
      "cid:3080614"
     ],
     [
      "Oksaziridin",
      "cid:15817734"
     ],
     [
      "2,4-Oksazolidinedion",
      "cid:97389"
     ],
     [
      "Oksibendazol",
      "cid:4622"
     ],
     [
      "2-Oksim 2,3-bütanedion",
      "cid:6398969"
     ],
     [
      "Oktil 2-siyanoakrilat",
      "cid:23167"
     ],
     [
      "2-Oktil siyanoakrilat",
      "cid:9815689"
     ],
     [
      "Oktilbisikloheptenedikarboksimit",
      "cid:8227"
     ],
     [
      "Oleilamin",
      "cid:5356789"
     ],
     [
      "Olodaterol",
      "cid:11504295"
     ],
     [
      "Opipramol",
      "cid:9417"
     ],
     [
      "Optokin",
      "cid:87880"
     ],
     [
      "Ormeloksifen",
      "cid:35805"
     ],
     [
      "Ozagrel",
      "cid:5282440"
     ],
     [
      "Pakritinib",
      "cid:46216796"
     ],
     [
      "Pempidin",
      "cid:6603"
     ],
     [
      "Pentametildietilenetriamin",
      "cid:18196"
     ],
     [
      "2-Pentanamin",
      "cid:12246"
     ],
     [
      "3-Pentanamin",
      "cid:12019"
     ],
     [
      "Pentetileneheksamin",
      "cid:19990"
     ],
     [
      "Perilenediimit",
      "cid:66475"
     ],
     [
      "Peroksiasetil nitrat",
      "cid:16782"
     ],
     [
      "Pilsikainid",
      "cid:4820"
     ],
     [
      "1-Piperidinekarboksaldehid",
      "cid:17429"
     ],
     [
      "4-Piperidon",
      "cid:33721"
     ],
     [
      "Pipradrol",
      "cid:10083"
     ],
     [
      "Pirazolo(1,5-a)pirimidin",
      "cid:11636795"
     ],
     [
      "Piribenzoksim",
      "cid:178117"
     ],
     [
      "Piridin-2-karbonitril",
      "cid:7522"
     ],
     [
      "2-Piridineetanamin",
      "cid:75919"
     ],
     [
      "2-Piridinemetanamin",
      "cid:19509"
     ],
     [
      "Piridinyum",
      "cid:4989215"
     ],
     [
      "1-(2-Pirimidinil)piperazin",
      "cid:88747"
     ],
     [
      "4-Pirolidinopiridin",
      "cid:75567"
     ],
     [
      "3-Pirolin",
      "cid:66059"
     ],
     [
      "Pivalonitril",
      "cid:12416"
     ],
     [
      "Plazomisin",
      "cid:42613186"
     ],
     [
      "Porfirinogen",
      "cid:9548659"
     ],
     [
      "Pramokain",
      "cid:4886"
     ],
     [
      "Pregnenolon 16α-karbonitril",
      "cid:15032"
     ],
     [
      "Pronetalol",
      "cid:4930"
     ],
     [
      "Propasetamol",
      "cid:68865"
     ],
     [
      "Propidyum monoazid",
      "cid:3035529"
     ],
     [
      "Propil izosiyanat",
      "cid:61033"
     ],
     [
      "2-Propinenitril",
      "cid:14055"
     ],
     [
      "Propoksikain",
      "cid:6843"
     ],
     [
      "Raktopamin",
      "cid:56052"
     ],
     [
      "Ramosetron",
      "cid:108000"
     ],
     [
      "Remasemit",
      "cid:60511"
     ],
     [
      "Risdiplam",
      "cid:118513932"
     ],
     [
      "Rogletimit",
      "cid:56487"
     ],
     [
      "Ruboksistaurin",
      "cid:153999"
     ],
     [
      "4-[(S)-hidroksi-[(2R)-piperidin-2-il]metil]benzen-1,2-diol",
      "cid:36283"
     ],
     [
      "Sarpogrelat",
      "cid:5160"
     ],
     [
      "Seknidazol",
      "cid:71815"
     ],
     [
      "Selosidin",
      "cid:10971"
     ],
     [
      "Semagasestat",
      "cid:9843750"
     ],
     [
      "Sibenzolin",
      "cid:2747"
     ],
     [
      "Sikloheksil izosiyanat",
      "cid:18502"
     ],
     [
      "N-Sikloheksil-2-pirolidon",
      "cid:81278"
     ],
     [
      "8-Siklopentilteofilin",
      "cid:1917"
     ],
     [
      "Siklopropilamin",
      "cid:69828"
     ],
     [
      "Silostamit",
      "cid:2753"
     ],
     [
      "Sinamonitril",
      "cid:1550846"
     ],
     [
      "Sirazolin",
      "cid:2765"
     ],
     [
      "4-Siyano-4'-pentilbifenil",
      "cid:92319"
     ],
     [
      "3-Siyanopiridin",
      "cid:79"
     ],
     [
      "Solifenasin",
      "cid:154059"
     ],
     [
      "Solvent violet 13",
      "cid:6680"
     ],
     [
      "Statin",
      "cid:123915"
     ],
     [
      "Talampanel",
      "cid:164509"
     ],
     [
      "Tandospiron",
      "cid:91273"
     ],
     [
      "Tarikidar",
      "cid:148201"
     ],
     [
      "Tasosartan",
      "cid:60919"
     ],
     [
      "Tepotinib",
      "cid:25171648"
     ],
     [
      "Terodilin",
      "cid:23480"
     ],
     [
      "1,2,3,4-Tetrahidro-1-naftilamin",
      "cid:18066"
     ],
     [
      "1,2,3,4-Tetrahidrokarbazol",
      "cid:13664"
     ],
     [
      "1,1,3,3-Tetrametilguanidin",
      "cid:66460"
     ],
     [
      "Tetrapropilamonyum",
      "cid:9559"
     ],
     [
      "Tetrasiyanoetilen",
      "cid:12635"
     ],
     [
      "Tinuvin 770",
      "cid:164282"
     ],
     [
      "L-Tironin",
      "cid:5461103"
     ],
     [
      "Toloksaton",
      "cid:34521"
     ],
     [
      "Traksoprodil",
      "cid:219101"
     ],
     [
      "Tramazolin",
      "cid:5524"
     ],
     [
      "2',3',5'-Tri-O-asetiluridin",
      "cid:20058"
     ],
     [
      "Trialil siyanurat",
      "cid:7555"
     ],
     [
      "Trialilamin",
      "cid:7617"
     ],
     [
      "Triazabisiklodesen",
      "cid:79873"
     ],
     [
      "Trifenilamin",
      "cid:11775"
     ],
     [
      "2,4,5-Trifenilimidazol",
      "cid:10232"
     ],
     [
      "Triizopropanolamin",
      "cid:24730"
     ],
     [
      "Triizopropilamin",
      "cid:61924"
     ],
     [
      "Trimekain",
      "cid:12028"
     ],
     [
      "2,2,4-Trimetil-1,2-dihidrokinolin",
      "cid:8981"
     ],
     [
      "2,4,6-Trimetilanilin",
      "cid:6913"
     ],
     [
      "Trimetilasetamit",
      "cid:12957"
     ],
     [
      "1,2,3-Trinitrobenzen",
      "cid:521922"
     ],
     [
      "Trinitrometan",
      "cid:10602"
     ],
     [
      "Trioksifen",
      "cid:50139"
     ],
     [
      "Tris(2-piridilmetil)amin",
      "cid:379259"
     ],
     [
      "Troksasitabin",
      "cid:454194"
     ],
     [
      "Tropan",
      "cid:637986"
     ],
     [
      "U-69593",
      "cid:105104"
     ],
     [
      "Valpromit",
      "cid:71113"
     ],
     [
      "(+-)-Vasizin",
      "cid:72610"
     ],
     [
      "Vernakalant",
      "cid:9930049"
     ],
     [
      "Vilazodon",
      "cid:6918314"
     ],
     [
      "Vinilamin",
      "cid:11642"
     ],
     [
      "N-Vinilkaprolaktam",
      "cid:75227"
     ],
     [
      "N-Vinilkarbazol",
      "cid:15143"
     ],
     [
      "Viramidin",
      "cid:451448"
     ],
     [
      "Zebularin",
      "cid:100016"
     ]
    ]
   },
   {
    "title": "Halojenli bileşikler (genişletilmiş) (A–D)",
    "items": [
     [
      "Adipoil klorür",
      "cid:61034"
     ],
     [
      "Alidoklor",
      "cid:7157"
     ],
     [
      "Alil iyodür",
      "cid:11166"
     ],
     [
      "Alil kloroformat",
      "cid:18052"
     ],
     [
      "Alklometason",
      "cid:5311000"
     ],
     [
      "Alpidem",
      "cid:54897"
     ],
     [
      "Anasetrapib",
      "cid:11556427"
     ],
     [
      "Apafant",
      "cid:65889"
     ],
     [
      "Asetil bromür",
      "cid:10482"
     ],
     [
      "Asiminib",
      "cid:72165228"
     ],
     [
      "Asundeksian",
      "cid:135206011"
     ],
     [
      "Atogepant",
      "cid:72163100"
     ],
     [
      "Avakopan",
      "cid:49841217"
     ],
     [
      "Avapritinib",
      "cid:118023034"
     ],
     [
      "Azit",
      "cid:5561"
     ],
     [
      "Azosemit",
      "cid:2273"
     ],
     [
      "Beklamit",
      "cid:10391"
     ],
     [
      "Beklometazon",
      "cid:20469"
     ],
     [
      "Benfluoreks",
      "cid:2318"
     ],
     [
      "Benzal klorür",
      "cid:7411"
     ],
     [
      "Benzen, (3-kloro-1-propenil)-",
      "cid:94242"
     ],
     [
      "Benzen, 1,3-bis(trifluorometil)-",
      "cid:223106"
     ],
     [
      "Benzenesülfonil klorür",
      "cid:7369"
     ],
     [
      "Benzil bromür",
      "cid:7498"
     ],
     [
      "Benzil florür",
      "cid:9591"
     ],
     [
      "Benzil iyodür",
      "cid:12098"
     ],
     [
      "Benzil kloroformat",
      "cid:10387"
     ],
     [
      "Benzonitril, 4-bromo-",
      "cid:12162"
     ],
     [
      "Benzotriklorid",
      "cid:7367"
     ],
     [
      "Betametason valerat",
      "cid:16533"
     ],
     [
      "Betriksaban",
      "cid:10275777"
     ],
     [
      "Biktegravir",
      "cid:90311989"
     ],
     [
      "Bis(2-kloroetil) eter",
      "cid:8115"
     ],
     [
      "Bis(klorometil) eter",
      "cid:10967"
     ],
     [
      "Bistrifluron",
      "cid:10275455"
     ],
     [
      "Blonanserin",
      "cid:125564"
     ],
     [
      "Bretilyum",
      "cid:2431"
     ],
     [
      "Brom krezol moru",
      "cid:8273"
     ],
     [
      "Brom krezol yeşili",
      "cid:6451"
     ],
     [
      "N-bromo süksinimid",
      "cid:67184"
     ],
     [
      "1-Bromo-3-kloropropan",
      "cid:8006"
     ],
     [
      "1-Bromo-4-fluorobenzen",
      "cid:9993"
     ],
     [
      "1-Bromo-4-iyodobenzen",
      "cid:11522"
     ],
     [
      "5-Bromo-4-kloro-3-indolil fosfat",
      "cid:65409"
     ],
     [
      "5-Bromo-5-nitro-1,3-dioksan",
      "cid:1807"
     ],
     [
      "8-Bromo-kamp",
      "cid:32014"
     ],
     [
      "4-Bromoanilin",
      "cid:7807"
     ],
     [
      "2-Bromoanilin",
      "cid:11992"
     ],
     [
      "3-Bromoanilin",
      "cid:11562"
     ],
     [
      "4-Bromoanizol",
      "cid:7730"
     ],
     [
      "2-Bromoanizol",
      "cid:11358"
     ],
     [
      "2-Bromoasetamit",
      "cid:69632"
     ],
     [
      "Bromoasetil bromür",
      "cid:61147"
     ],
     [
      "4-Bromobenzaldehid",
      "cid:70741"
     ],
     [
      "3-Bromobenzaldehid",
      "cid:76583"
     ],
     [
      "4-Bromobenzoik asit",
      "cid:11464"
     ],
     [
      "4-Bromobifenil",
      "cid:7101"
     ],
     [
      "1-Bromodekan",
      "cid:8173"
     ],
     [
      "1-Bromododekan",
      "cid:8919"
     ],
     [
      "1-Bromoheksan",
      "cid:8101"
     ],
     [
      "Bromoklorometan",
      "cid:6333"
     ],
     [
      "1-Bromonaftalen",
      "cid:7001"
     ],
     [
      "2-Bromonaftalen",
      "cid:11372"
     ],
     [
      "1-Bromooktan",
      "cid:8140"
     ],
     [
      "4-Bromopiridin",
      "cid:14268"
     ],
     [
      "3-Bromopiridin",
      "cid:12286"
     ],
     [
      "Bromopiruvik asit",
      "cid:70684"
     ],
     [
      "2-Bromotiyofen",
      "cid:13851"
     ],
     [
      "3-Bromotiyofen",
      "cid:13383"
     ],
     [
      "3-Bromotoluen",
      "cid:11560"
     ],
     [
      "Bromotriflorometan",
      "cid:6384"
     ],
     [
      "Bromotriklorometan",
      "cid:6383"
     ],
     [
      "Bromotrimetilsilan",
      "cid:76113"
     ],
     [
      "5-Bromurasil",
      "cid:5802"
     ],
     [
      "5-Bromuridin",
      "cid:91494"
     ],
     [
      "Bropirimin",
      "cid:135413497"
     ],
     [
      "T-bütil bromür",
      "cid:10485"
     ],
     [
      "tert-Bütil hipoklorit",
      "cid:521297"
     ],
     [
      "tert-Bütildimetilsilil klorür",
      "cid:28928"
     ],
     [
      "Bütiril klorür",
      "cid:8855"
     ],
     [
      "Darapladib",
      "cid:9939609"
     ],
     [
      "Darolutamid",
      "cid:67171867"
     ],
     [
      "Dekabromodifenil eter",
      "cid:14410"
     ],
     [
      "Dekabromodifeniletan",
      "cid:10985889"
     ],
     [
      "Dekslansoprazol",
      "cid:9578005"
     ],
     [
      "Delafloksasin",
      "cid:487101"
     ],
     [
      "Derakoksib",
      "cid:3058754"
     ],
     [
      "N-Desmetilklozapin",
      "cid:135409468"
     ],
     [
      "1,4-Dibromobenzen",
      "cid:7804"
     ],
     [
      "1,2-Dibromobenzen",
      "cid:11414"
     ],
     [
      "1,3-Dibromobenzen",
      "cid:7927"
     ],
     [
      "1,4-Dibromobutan",
      "cid:8056"
     ],
     [
      "Dibromodifluorometan",
      "cid:6382"
     ],
     [
      "1,1-Dibromoetan",
      "cid:11201"
     ],
     [
      "1,2-Dibromoeten",
      "cid:10897"
     ],
     [
      "1,6-Dibromoheksan",
      "cid:12368"
     ],
     [
      "1,8-Dibromooktan",
      "cid:78310"
     ],
     [
      "1,5-Dibromopentan",
      "cid:8100"
     ],
     [
      "1,3-Dibromopropan",
      "cid:8001"
     ],
     [
      "1,2-Dibromopropan",
      "cid:6553"
     ],
     [
      "(Dietilamino)sülfur trifluorid",
      "cid:123472"
     ],
     [
      "Difloksasin",
      "cid:56206"
     ],
     [
      "Diflorason",
      "cid:71415"
     ],
     [
      "Diflorason diasetat",
      "cid:71414"
     ],
     [
      "Diflukortolon",
      "cid:11954369"
     ],
     [
      "Diflukortolon valerat",
      "cid:91670"
     ],
     [
      "Difluoroasetik asit",
      "cid:9788"
     ],
     [
      "1,2-Difluorobenzen",
      "cid:9706"
     ],
     [
      "1,3-Difluorobenzen",
      "cid:9741"
     ],
     [
      "4,4'-Difluorobenzofenon",
      "cid:9582"
     ],
     [
      "Difosgen",
      "cid:10426"
     ],
     [
      "1,1-Dikloro-1-floroetan",
      "cid:15586"
     ],
     [
      "2,6-Dikloro-1,4-benzokinon",
      "cid:12771"
     ],
     [
      "1,2-Dikloro-4-nitrobenzen",
      "cid:7443"
     ],
     [
      "2,4-Dikloroanilin",
      "cid:11123"
     ],
     [
      "2,3-Dikloroanilin",
      "cid:11844"
     ],
     [
      "2,5-Dikloroanilin",
      "cid:7262"
     ],
     [
      "Dikloroasetaldehid",
      "cid:6576"
     ],
     [
      "Dikloroasetil klorür",
      "cid:6593"
     ],
     [
      "3,3'-Diklorobenzidin",
      "cid:7070"
     ],
     [
      "4,4'-Diklorobenzofenon",
      "cid:7034"
     ],
     [
      "1,4-Diklorobutan",
      "cid:8059"
     ],
     [
      "4,4'-Diklorodifenil sülfon",
      "cid:6625"
     ],
     [
      "Diklorodifenilsilan",
      "cid:6627"
     ],
     [
      "Diklorodimetilsilan",
      "cid:6398"
     ],
     [
      "2,6-Diklorofenol",
      "cid:6899"
     ],
     [
      "3,5-Diklorofenol",
      "cid:11571"
     ],
     [
      "2,5-Diklorofenol",
      "cid:66"
     ],
     [
      "3,4-Diklorofenol",
      "cid:7258"
     ],
     [
      "Diklorofluorometan",
      "cid:6370"
     ],
     [
      "Dikloroizoproterenol",
      "cid:5806"
     ],
     [
      "1,3-Dikloropropan",
      "cid:8881"
     ],
     [
      "1,1-Dikloropropan",
      "cid:6573"
     ],
     [
      "1,1-Diklorotetrafloroetan",
      "cid:9775"
     ],
     [
      "Dimetilkarbamoil klorür",
      "cid:6598"
     ]
    ]
   },
   {
    "title": "Halojenli bileşikler (genişletilmiş) (D–K)",
    "items": [
     [
      "3,5-Dinitrobenzoil klorür",
      "cid:7432"
     ],
     [
      "Dodekanoil klorür",
      "cid:8166"
     ],
     [
      "Doravirin",
      "cid:58460047"
     ],
     [
      "Dötorlenmiş kloroform",
      "cid:71583"
     ],
     [
      "Duvelisib",
      "cid:50905713"
     ],
     [
      "Efinakonazol",
      "cid:489181"
     ],
     [
      "Ekopipam",
      "cid:107930"
     ],
     [
      "Eksatekan",
      "cid:151115"
     ],
     [
      "Eliprodil",
      "cid:60703"
     ],
     [
      "Etikloprid",
      "cid:57267"
     ],
     [
      "Etil bromoasetat",
      "cid:7748"
     ],
     [
      "Etil kloroasetat",
      "cid:7751"
     ],
     [
      "Etil trifluoroasetat",
      "cid:9794"
     ],
     [
      "Etofibrat",
      "cid:65777"
     ],
     [
      "Faklofen",
      "cid:1641"
     ],
     [
      "Fenasil bromür",
      "cid:6259"
     ],
     [
      "Fenazepam",
      "cid:40113"
     ],
     [
      "Fenetil bromür",
      "cid:7666"
     ],
     [
      "Fenil fosforus diklorid",
      "cid:12573"
     ],
     [
      "Fenil triflimit",
      "cid:142176"
     ],
     [
      "Feniltriklorosilan",
      "cid:7372"
     ],
     [
      "Fenklofenak",
      "cid:65394"
     ],
     [
      "Fialuridin",
      "cid:50313"
     ],
     [
      "Florbetapir F-18",
      "cid:24822371"
     ],
     [
      "Fluindion",
      "cid:68942"
     ],
     [
      "Fluniksin",
      "cid:38081"
     ],
     [
      "1-Fluoro-2-nitrobenzen",
      "cid:73895"
     ],
     [
      "4-Fluoroanilin",
      "cid:9731"
     ],
     [
      "4-Fluorobenzoik asit",
      "cid:9973"
     ],
     [
      "2-Fluorobenzoik asit",
      "cid:9935"
     ],
     [
      "4-Fluorobenzonitril",
      "cid:14517"
     ],
     [
      "1-Fluorobutan",
      "cid:16908"
     ],
     [
      "2-Fluoroetanol",
      "cid:9737"
     ],
     [
      "Fluoroimit",
      "cid:93228"
     ],
     [
      "P-fluoronitrobenzen",
      "cid:9590"
     ],
     [
      "3'-Fluorotimidin",
      "cid:33039"
     ],
     [
      "Fluprednizolon",
      "cid:5876"
     ],
     [
      "Fluralaner",
      "cid:25144319"
     ],
     [
      "Fluroksen",
      "cid:9844"
     ],
     [
      "Flurotil",
      "cid:9528"
     ],
     [
      "Foretinib",
      "cid:42642645"
     ],
     [
      "Fosaprepitant",
      "cid:135413538"
     ],
     [
      "Fostamatinib",
      "cid:11671467"
     ],
     [
      "Ftaloil klorür",
      "cid:6955"
     ],
     [
      "2-Furankarbonil klorür",
      "cid:68242"
     ],
     [
      "Furilazol",
      "cid:86187"
     ],
     [
      "X-Gal",
      "cid:65181"
     ],
     [
      "Glafenin",
      "cid:3474"
     ],
     [
      "GW 501516",
      "cid:9803963"
     ],
     [
      "Halofuginon, (-)-",
      "cid:400772"
     ],
     [
      "Halometason",
      "cid:9846332"
     ],
     [
      "Haloprogin",
      "cid:3561"
     ],
     [
      "Heksabromobenzen",
      "cid:6905"
     ],
     [
      "1,1,1,5,5,5-Heksafluoro-2,4-pentanedion",
      "cid:73706"
     ],
     [
      "Heksafluoroetan",
      "cid:6431"
     ],
     [
      "4,4'-(Heksafluoroizopropiliden)diftalik anhidrit",
      "cid:70677"
     ],
     [
      "Heksafluoropropilen oksit",
      "cid:9883"
     ],
     [
      "Heksanoil klorür",
      "cid:67340"
     ],
     [
      "Hekzakloroaseton",
      "cid:8303"
     ],
     [
      "Hekzaklorosiklopentadien",
      "cid:6478"
     ],
     [
      "4-Hidroksisiklofosfamit",
      "cid:99735"
     ],
     [
      "Hkfk 124",
      "cid:17822"
     ],
     [
      "Ivosidenib",
      "cid:71657455"
     ],
     [
      "İdoksifen",
      "cid:3034011"
     ],
     [
      "İedans",
      "cid:91621"
     ],
     [
      "İniparib",
      "cid:9796068"
     ],
     [
      "İometopan",
      "cid:108220"
     ],
     [
      "İrsogladin",
      "cid:3752"
     ],
     [
      "İsaglitazon",
      "cid:204109"
     ],
     [
      "4-İyodoantipirin",
      "cid:8522"
     ],
     [
      "İyodoetilen",
      "cid:68976"
     ],
     [
      "2-İyodofenol",
      "cid:10784"
     ],
     [
      "1-İyodoheksan",
      "cid:12527"
     ],
     [
      "N-İyodosuksinimit",
      "cid:120273"
     ],
     [
      "İzobutil klorür",
      "cid:10554"
     ],
     [
      "İzobutiril klorür",
      "cid:62325"
     ],
     [
      "İzoftaloil klorür",
      "cid:7451"
     ],
     [
      "İzopropil iyodür",
      "cid:6362"
     ],
     [
      "İzopropil kloroformat",
      "cid:7917"
     ],
     [
      "JQ1 kompund",
      "cid:46907787"
     ],
     [
      "Kanertinib",
      "cid:156414"
     ],
     [
      "Kapivasertib",
      "cid:25227436"
     ],
     [
      "Kapmatinib",
      "cid:25145656"
     ],
     [
      "Karbazol violet",
      "cid:61387"
     ],
     [
      "Karbinoksamin",
      "cid:2564"
     ],
     [
      "Karbonil bromür",
      "cid:79057"
     ],
     [
      "Karbonil florür",
      "cid:9623"
     ],
     [
      "Karfentrazon",
      "cid:443229"
     ],
     [
      "Kinetazon",
      "cid:6307"
     ],
     [
      "Klimbazol",
      "cid:37907"
     ],
     [
      "Klobetason",
      "cid:71387"
     ],
     [
      "Kloranilik asit",
      "cid:66604"
     ],
     [
      "Klormadinon",
      "cid:5284533"
     ],
     [
      "Klornafazin",
      "cid:10307"
     ],
     [
      "Klornidin",
      "cid:33497"
     ],
     [
      "Kloro metilformat",
      "cid:12616564"
     ],
     [
      "3-Kloro-1-propin",
      "cid:12221"
     ],
     [
      "1-Kloro-1,1-difluoroetan",
      "cid:6388"
     ],
     [
      "3-Kloro-2-metil-1-propen",
      "cid:11241"
     ],
     [
      "1-Kloro-2-propanol",
      "cid:31370"
     ],
     [
      "1-Kloro-3-nitrobenzen",
      "cid:8489"
     ],
     [
      "1-Kloro-4-(klorometil)benzen",
      "cid:7723"
     ],
     [
      "1-Kloroantrakinon",
      "cid:6709"
     ],
     [
      "Kloroasetonitril",
      "cid:7856"
     ],
     [
      "2-Klorobenzaldehid",
      "cid:6996"
     ],
     [
      "3-Klorobenzaldehid",
      "cid:11477"
     ],
     [
      "4-Klorobenzonitril",
      "cid:12163"
     ],
     [
      "2-Klorobutan",
      "cid:6563"
     ],
     [
      "Klorodifenilfosfin",
      "cid:66180"
     ],
     [
      "Klorodimetilsilan",
      "cid:66108"
     ],
     [
      "1-Klorododekan",
      "cid:8192"
     ],
     [
      "2-Kloroetil etil sülfür",
      "cid:12733"
     ],
     [
      "1-Kloroetil kloroformat",
      "cid:521305"
     ],
     [
      "Klorofenol red",
      "cid:20486"
     ],
     [
      "1-Kloroheksan",
      "cid:10992"
     ],
     [
      "Kloroiyodometan",
      "cid:11644"
     ],
     [
      "2-Klorokinolin",
      "cid:11928"
     ],
     [
      "2-Klorometil 2-(trimetilsilil)etil eter",
      "cid:2724271"
     ],
     [
      "1-Kloronaftalen",
      "cid:7003"
     ],
     [
      "2-Kloronaftalen",
      "cid:7056"
     ],
     [
      "1-Klorooktan",
      "cid:8142"
     ],
     [
      "1-Kloropentan",
      "cid:10977"
     ],
     [
      "2-Kloropiridin",
      "cid:7977"
     ],
     [
      "3-Kloropiridin",
      "cid:12287"
     ],
     [
      "4-Kloropiridin",
      "cid:12288"
     ],
     [
      "1-Kloropropan",
      "cid:10899"
     ],
     [
      "2-Kloropropan",
      "cid:6361"
     ],
     [
      "3-Kloropropionik asit",
      "cid:7899"
     ],
     [
      "Klorosikloheksan",
      "cid:10952"
     ],
     [
      "O-klorostiren",
      "cid:14906"
     ],
     [
      "Klorosülfonil izosiyanat",
      "cid:70918"
     ],
     [
      "2-Klorotoluen",
      "cid:7238"
     ],
     [
      "3-Klorotoluen",
      "cid:7931"
     ],
     [
      "Klorotrietilsilan",
      "cid:13819"
     ],
     [
      "Klorotriflorometan",
      "cid:6392"
     ]
    ]
   },
   {
    "title": "Halojenli bileşikler (genişletilmiş) (K–V)",
    "items": [
     [
      "Klorotrimetilsilan",
      "cid:6397"
     ],
     [
      "Klorozotosin",
      "cid:451706"
     ],
     [
      "Klorsiklizin",
      "cid:2710"
     ],
     [
      "Klotiapin",
      "cid:16351"
     ],
     [
      "Klotiazepam",
      "cid:2811"
     ],
     [
      "Kpa",
      "cid:123807"
     ],
     [
      "Laduviglusib",
      "cid:9956119"
     ],
     [
      "Laropiprant",
      "cid:9867642"
     ],
     [
      "Lasmiditan",
      "cid:11610526"
     ],
     [
      "Leptofos",
      "cid:30709"
     ],
     [
      "Levamlodipin",
      "cid:9822750"
     ],
     [
      "Likofelon",
      "cid:133021"
     ],
     [
      "Linifanib",
      "cid:11485656"
     ],
     [
      "Lodoksamit",
      "cid:44564"
     ],
     [
      "Lorkainid",
      "cid:42884"
     ],
     [
      "Loteprednol",
      "cid:9865442"
     ],
     [
      "Mafosfamit",
      "cid:76968809"
     ],
     [
      "Manomustin",
      "cid:3033867"
     ],
     [
      "Metanesülfonil florür",
      "cid:11207"
     ],
     [
      "Metanesülfonil klorür",
      "cid:31297"
     ],
     [
      "Metil bromoasetat",
      "cid:60984"
     ],
     [
      "Metil kloroasetat",
      "cid:7295"
     ],
     [
      "Metil triflat",
      "cid:9526"
     ],
     [
      "Metil trifluorometil keton",
      "cid:9871"
     ],
     [
      "N-Metil-N-(trimetilsilil)trifluoroasetamit",
      "cid:32510"
     ],
     [
      "Metilen klorür-d2",
      "cid:160586"
     ],
     [
      "Metilfosfonik difluorid",
      "cid:69610"
     ],
     [
      "Metoflutrin 100 mikrog/ml asetonitril",
      "cid:656636"
     ],
     [
      "Metrizoik asit",
      "cid:2528"
     ],
     [
      "Mipafoks",
      "cid:9738"
     ],
     [
      "Monobromobiman",
      "cid:114810"
     ],
     [
      "Mosaprid",
      "cid:119584"
     ],
     [
      "Muzolimin",
      "cid:41386"
     ],
     [
      "Nadifloksasin",
      "cid:4410"
     ],
     [
      "Netupitant",
      "cid:6451149"
     ],
     [
      "Nikotinoil klorür",
      "cid:82604"
     ],
     [
      "Norfluoksetin",
      "cid:4541"
     ],
     [
      "Norketamin",
      "cid:123767"
     ],
     [
      "Odanakatib",
      "cid:10152654"
     ],
     [
      "Oktaklorodibenzo-P-dioksin",
      "cid:18636"
     ],
     [
      "Oktakloronaftalen",
      "cid:16692"
     ],
     [
      "Okzalil klorür",
      "cid:65578"
     ],
     [
      "Paraklorobenzotriflorür",
      "cid:7394"
     ],
     [
      "Pazufloksasin",
      "cid:65957"
     ],
     [
      "Peksidartinib",
      "cid:25151352"
     ],
     [
      "1,1,3,3,3-Pentafluoro-2-(trifluorometil)-1-propen",
      "cid:61109"
     ],
     [
      "1,1,1,3,3-Pentafluorobutan",
      "cid:67884"
     ],
     [
      "Pentafluorofenol",
      "cid:13041"
     ],
     [
      "Pentafluoropropionik asit",
      "cid:62356"
     ],
     [
      "Pentaklorotiyofenol",
      "cid:8620"
     ],
     [
      "Perfluoro(metil vinil eter)",
      "cid:14474"
     ],
     [
      "Perfluorodekanoik asit",
      "cid:9555"
     ],
     [
      "Perfluoroheksanesülfonik asit",
      "cid:67734"
     ],
     [
      "Perfluoroheksanoik asit",
      "cid:67542"
     ],
     [
      "Perfluorooktanesülfonamit",
      "cid:69785"
     ],
     [
      "Pikolil klorür",
      "cid:23393"
     ],
     [
      "Piriprol",
      "cid:12056859"
     ],
     [
      "Ponazuril",
      "cid:3050408"
     ],
     [
      "Pralsetinib",
      "cid:129073603"
     ],
     [
      "Pretomanid",
      "cid:456199"
     ],
     [
      "Progabid",
      "cid:44115"
     ],
     [
      "Propan, 1-fluoro-",
      "cid:9998"
     ],
     [
      "Propargil bromür",
      "cid:7842"
     ],
     [
      "Prukaloprid",
      "cid:3052762"
     ],
     [
      "Rafoksanid",
      "cid:31475"
     ],
     [
      "Relugoliks",
      "cid:10348973"
     ],
     [
      "Resmetirom",
      "cid:15981237"
     ],
     [
      "Rimegepant",
      "cid:51049968"
     ],
     [
      "Ripasudil",
      "cid:9863672"
     ],
     [
      "Roz bengal lakton",
      "cid:69439"
     ],
     [
      "Saklofen",
      "cid:122150"
     ],
     [
      "Saredutant",
      "cid:104974"
     ],
     [
      "Sebakoil klorür",
      "cid:66072"
     ],
     [
      "Sefazedon",
      "cid:71736"
     ],
     [
      "Sikloheksil bromür",
      "cid:7960"
     ],
     [
      "Sinamoil klorür",
      "cid:5354261"
     ],
     [
      "Siponimod",
      "cid:44599207"
     ],
     [
      "Sitaksentan",
      "cid:216235"
     ],
     [
      "Siyanogen bromür",
      "cid:10476"
     ],
     [
      "Siyanogen florür ((CN)F)",
      "cid:137036"
     ],
     [
      "Sorbinil",
      "cid:337359"
     ],
     [
      "Sotagliflozin",
      "cid:24831714"
     ],
     [
      "Sulindak sülfon",
      "cid:5472495"
     ],
     [
      "Süksinil klorür",
      "cid:10970"
     ],
     [
      "Sülfaklorpiridazin",
      "cid:6634"
     ],
     [
      "Tafluprost",
      "cid:9868491"
     ],
     [
      "Tarenflurbil",
      "cid:92337"
     ],
     [
      "Teksas red",
      "cid:452705"
     ],
     [
      "Tereftaloil klorür",
      "cid:7488"
     ],
     [
      "Tetrabromobisfenol A",
      "cid:6618"
     ],
     [
      "1,1,2,2-Tetrabromoetan",
      "cid:6588"
     ],
     [
      "1,1,2,2-Tetrafluoroetan",
      "cid:9667"
     ],
     [
      "2,3,3,3-Tetrafluoropropen",
      "cid:2776731"
     ],
     [
      "1,2,4,5-Tetraklorobenzen",
      "cid:7270"
     ],
     [
      "2,3,7,8-Tetraklorodibenzofuran",
      "cid:39929"
     ],
     [
      "Tipirasil",
      "cid:6323266"
     ],
     [
      "Tiroksin",
      "cid:853"
     ],
     [
      "Tiyofosgen",
      "cid:10040"
     ],
     [
      "Toltrazuril",
      "cid:68591"
     ],
     [
      "4-Toluenesülfonil klorür",
      "cid:7397"
     ],
     [
      "Triamsinolon heksasetonid",
      "cid:21826"
     ],
     [
      "Tribromoetanol",
      "cid:6400"
     ],
     [
      "Triflik asit",
      "cid:62406"
     ],
     [
      "1,1,1-Trifluoro-2,4-pentanedion",
      "cid:73943"
     ],
     [
      "Trifluoroasetat",
      "cid:84468"
     ],
     [
      "1,1,2-Trifluoroetan",
      "cid:9890"
     ],
     [
      "Trifluorometanesülfonik anhidrit",
      "cid:67749"
     ],
     [
      "3-(Trifluorometil)anilin",
      "cid:7375"
     ],
     [
      "4-(Trifluorometil)anilin",
      "cid:9964"
     ],
     [
      "1-(3-(Trifluorometil)fenil)piperazin",
      "cid:4296"
     ],
     [
      "(Trifluorometil)trimetilsilan",
      "cid:552549"
     ],
     [
      "Trifluoroperasetik asit",
      "cid:10290812"
     ],
     [
      "Trikloroasetamit",
      "cid:61144"
     ],
     [
      "Trikloroasetil klorür",
      "cid:6420"
     ],
     [
      "Trikloroasetonitril",
      "cid:11011"
     ],
     [
      "1,3,5-Triklorobenzen",
      "cid:7950"
     ],
     [
      "2,2,2-Trikloroetil kloroformat",
      "cid:87063"
     ],
     [
      "Trikloroetilsilan",
      "cid:8260"
     ],
     [
      "2,4,6-Triklorofenol",
      "cid:6914"
     ],
     [
      "Triklorometilsilan",
      "cid:6399"
     ],
     [
      "1,2,3-Trikloropropan",
      "cid:7285"
     ],
     [
      "Trimetilsilil iyodür",
      "cid:85247"
     ],
     [
      "Trimetilsilil triflat",
      "cid:65367"
     ],
     [
      "Tris(1,3-dikloro-2-propil) fosfat",
      "cid:26177"
     ],
     [
      "Tris(2-kloroizopropil) fosfat",
      "cid:26176"
     ],
     [
      "Tris(2,3-dibromopropil) fosfat",
      "cid:31356"
     ],
     [
      "Tritil klorür",
      "cid:6456"
     ],
     [
      "Ubrogepant",
      "cid:68748835"
     ],
     [
      "Valeril klorür",
      "cid:61186"
     ],
     [
      "Verisiguat",
      "cid:54674461"
     ],
     [
      "Vikrivirok",
      "cid:3009355"
     ],
     [
      "Vin 35428",
      "cid:105056"
     ],
     [
      "P-vinilbenzil klorür",
      "cid:74126"
     ],
     [
      "Vonoprazan",
      "cid:15981397"
     ]
    ]
   },
   {
    "title": "Hidrokarbonlar (genişletilmiş)",
    "items": [
     [
      "Antantren",
      "cid:9118"
     ],
     [
      "Benzen-D6",
      "cid:71601"
     ],
     [
      "11H-Benzo(a)fluoren",
      "cid:9195"
     ],
     [
      "Benzo(J)fluoranten",
      "cid:9152"
     ],
     [
      "Benzo(k)fenantren",
      "cid:9136"
     ],
     [
      "Benzosiklobuten",
      "cid:69667"
     ],
     [
      "Bisiklo(1.1.1)pentan",
      "cid:136153"
     ],
     [
      "Bisiklo(4.1.0)heptan",
      "cid:9245"
     ],
     [
      "Bisiklo(4.2.0)okta-1,3,5,7-tetren",
      "cid:77987"
     ],
     [
      "1-Buten, 2,3-dimetil-",
      "cid:11249"
     ],
     [
      "sec-Bütilbenzen",
      "cid:8680"
     ],
     [
      "4-tert-Bütiltoluen",
      "cid:7390"
     ],
     [
      "Damaran",
      "cid:9548714"
     ],
     [
      "1-dekin",
      "cid:12997"
     ],
     [
      "1,4-Dietilbenzen",
      "cid:7734"
     ],
     [
      "1,4-Difenil-1,3-bütadiin",
      "cid:70174"
     ],
     [
      "9,10-Difenilantrasen",
      "cid:15159"
     ],
     [
      "1,1-Difeniletan",
      "cid:11918"
     ],
     [
      "1,1-Difeniletilen",
      "cid:10740"
     ],
     [
      "1,6-Difenilheksatrien",
      "cid:5376733"
     ],
     [
      "9,10-Dihidroantrasen",
      "cid:11940"
     ],
     [
      "1,4-Dihidronaftalen",
      "cid:69155"
     ],
     [
      "1,3-Diizopropilbenzen",
      "cid:7450"
     ],
     [
      "3,3-Dimetil-1-buten",
      "cid:11210"
     ],
     [
      "2,3-Dimetil-1,3-bütadien",
      "cid:10566"
     ],
     [
      "2,3-Dimetil-2-buten",
      "cid:11250"
     ],
     [
      "2,3-Dimetilheksan",
      "cid:11447"
     ],
     [
      "2,3-Dimetilpentan",
      "cid:11260"
     ],
     [
      "1,1-Dimetilsiklopropan",
      "cid:74202"
     ],
     [
      "3-Etilheksan",
      "cid:12096"
     ],
     [
      "3-Etilpentan",
      "cid:12048"
     ],
     [
      "Etilsiklobutan",
      "cid:252322"
     ],
     [
      "Etilsiklopropan",
      "cid:70933"
     ],
     [
      "Fenalen",
      "cid:9149"
     ],
     [
      "Fulven",
      "cid:136323"
     ],
     [
      "Heksasen",
      "cid:123044"
     ],
     [
      "1-Heksin",
      "cid:12732"
     ],
     [
      "2-Heksin",
      "cid:33629"
     ],
     [
      "(6)Helisen",
      "cid:98863"
     ],
     [
      "1-Heptin",
      "cid:12350"
     ],
     [
      "HEX-3-İn",
      "cid:13568"
     ],
     [
      "Hidrindan",
      "cid:10325"
     ],
     [
      "Hopan",
      "cid:10115"
     ],
     [
      "Housan",
      "cid:9101"
     ],
     [
      "Kauran",
      "cid:9548699"
     ],
     [
      "Kongresan",
      "cid:123154"
     ],
     [
      "Labdan",
      "cid:9548711"
     ],
     [
      "Lanostan",
      "cid:9548665"
     ],
     [
      "trans-β-METHYLSTYRENE",
      "cid:252325"
     ],
     [
      "9-Metilantrasen",
      "cid:13068"
     ],
     [
      "3-Metilbut-1-in",
      "cid:69019"
     ],
     [
      "9-Metilen-9H-fluoren",
      "cid:78147"
     ],
     [
      "Metilenesiklopropan",
      "cid:80245"
     ],
     [
      "Metilsiklopropan",
      "cid:11657"
     ],
     [
      "Norbornadien",
      "cid:8473"
     ],
     [
      "2-Norbornen",
      "cid:10352"
     ],
     [
      "2-Norbornen, 5-etiliden-",
      "cid:5365543"
     ],
     [
      "Okt-2-en",
      "cid:8126"
     ],
     [
      "Oktahidropentalen",
      "cid:136508"
     ],
     [
      "1-Oktin",
      "cid:12370"
     ],
     [
      "4-oktin",
      "cid:16029"
     ],
     [
      "Ovalen",
      "cid:67446"
     ],
     [
      "(2.2)Parasiklofan",
      "cid:74210"
     ],
     [
      "1,4-Pentadien",
      "cid:11587"
     ],
     [
      "Pentafen",
      "cid:519935"
     ],
     [
      "Pentalen",
      "cid:5460726"
     ],
     [
      "Pentametilbenzen",
      "cid:12784"
     ],
     [
      "1-Pentin",
      "cid:12309"
     ],
     [
      "2-Pentin",
      "cid:12310"
     ],
     [
      "Pisen",
      "cid:9162"
     ],
     [
      "Rubren",
      "cid:68203"
     ],
     [
      "Siklobutan, metil-",
      "cid:11725"
     ],
     [
      "Siklobütadien",
      "cid:136879"
     ],
     [
      "Siklobüten",
      "cid:69972"
     ],
     [
      "Siklodekan",
      "cid:9267"
     ],
     [
      "1,4-Sikloheksadien",
      "cid:12343"
     ],
     [
      "Sikloheksin",
      "cid:11079373"
     ],
     [
      "Sikloheptatrien",
      "cid:11000"
     ],
     [
      "Siklohepten",
      "cid:12363"
     ],
     [
      "Siklononan",
      "cid:136143"
     ],
     [
      "Siklopentadienid",
      "cid:3490527"
     ],
     [
      "Spiro(4.5)dekan",
      "cid:135982"
     ],
     [
      "1,2,3,5-Tetrametilbenzen",
      "cid:10695"
     ],
     [
      "1,3,5-Triizopropilbenzen",
      "cid:12860"
     ],
     [
      "2,4,4-Trimetil-1-penten",
      "cid:7868"
     ],
     [
      "2,2,3-Trimetilbutan",
      "cid:10044"
     ],
     [
      "2,3,4-Trimetilpentan",
      "cid:11269"
     ],
     [
      "Triptisen",
      "cid:92764"
     ]
    ]
   },
   {
    "title": "Karbonil bileşikleri: aldehit, keton, asit, ester",
    "items": [
     [
      "826-62-0",
      "cid:13223"
     ],
     [
      "1-Adamantanekarboksilik asit",
      "cid:13235"
     ],
     [
      "Adamantanon",
      "cid:64151"
     ],
     [
      "Alil asetat",
      "cid:11584"
     ],
     [
      "Alil metakrilat",
      "cid:7274"
     ],
     [
      "Amiloksat",
      "cid:1549789"
     ],
     [
      "Anekortav asetat",
      "cid:111332"
     ],
     [
      "Antantron",
      "cid:94183"
     ],
     [
      "9-Antrasenekarboksaldehid",
      "cid:69504"
     ],
     [
      "Asenaftenekinon",
      "cid:6724"
     ],
     [
      "Asetik-formik anhidrit",
      "cid:75269"
     ],
     [
      "Aseton-D6",
      "cid:522220"
     ],
     [
      "Asetonedikarboksilik asit",
      "cid:68328"
     ],
     [
      "Atamestan",
      "cid:57050"
     ],
     [
      "Avrin",
      "cid:5100"
     ],
     [
      "Benzilik asit",
      "cid:6463"
     ],
     [
      "Benzoilaseton",
      "cid:7166"
     ],
     [
      "5,5'-Bi-2-benzofuran-1,1',3,3'-tetron",
      "cid:75494"
     ],
     [
      "4,4'-Bis(4-hidroksifenil)valerik asit",
      "cid:67174"
     ],
     [
      "Bufadienolid",
      "cid:46173848"
     ],
     [
      "Burgeonal",
      "cid:64832"
     ],
     [
      "3-Butenoik asit",
      "cid:32743"
     ],
     [
      "β-BUTYROLACTONE",
      "cid:18303"
     ],
     [
      "Bütanedioik asit, 2,3-dihidroksi-, dietil ester, S-(R*,R*)-",
      "cid:62333"
     ],
     [
      "1,2,3,4-Bütanetetrakarboksilik asit",
      "cid:15560"
     ],
     [
      "tert-Bütil akrilat",
      "cid:15458"
     ],
     [
      "tert-Bütil metakrilat",
      "cid:11448"
     ],
     [
      "tert-Bütil peroksibenzoat",
      "cid:11966"
     ],
     [
      "4-tert-Bütilbenzoik asit",
      "cid:7403"
     ],
     [
      "Di-tert-bütil dikarbonat",
      "cid:90495"
     ],
     [
      "Diasetil peroksit",
      "cid:8040"
     ],
     [
      "Dibutil maleat",
      "cid:5271569"
     ],
     [
      "Dietil asetilenedikarboksilat",
      "cid:69803"
     ],
     [
      "Dietilen glikol monobutil eter asetat",
      "cid:31288"
     ],
     [
      "Difenik asit",
      "cid:10210"
     ],
     [
      "Difenil karbonat",
      "cid:7597"
     ],
     [
      "Dimetil asetilenedikarboksilat",
      "cid:12980"
     ],
     [
      "2,2-Dimetil-1,3-dioksan-4,6-dion",
      "cid:16249"
     ],
     [
      "3,3-Dimetilbutanal",
      "cid:76335"
     ],
     [
      "Dimetilolpropionik asit",
      "cid:78501"
     ],
     [
      "Dioksanon",
      "cid:18233"
     ],
     [
      "Dipropil peroksidikarbonat",
      "cid:85264"
     ],
     [
      "Dodesilsuksinik anhidrit",
      "cid:98107"
     ],
     [
      "Durokinon",
      "cid:68238"
     ],
     [
      "(1E,4E)-1,5-Difenil-1,4-pentadien-3-on",
      "cid:640180"
     ],
     [
      "Enzakamen",
      "cid:6434217"
     ],
     [
      "Estradiol sipionat",
      "cid:9403"
     ],
     [
      "Etil propiolat",
      "cid:12182"
     ],
     [
      "Fenil benzoat",
      "cid:7169"
     ],
     [
      "Fenil format",
      "cid:74626"
     ],
     [
      "1-Fenil-2-propen-1-on",
      "cid:13028"
     ],
     [
      "Fluoran",
      "cid:68994"
     ],
     [
      "Forbol 12,13-dibutirat",
      "cid:37783"
     ],
     [
      "Foron",
      "cid:10438"
     ],
     [
      "2'-Fukosilaktoz",
      "cid:170484"
     ],
     [
      "2,5-Furandikarboksaldehid",
      "cid:69980"
     ],
     [
      "Glikol salisilat",
      "cid:6880"
     ],
     [
      "Gliserol karbonat",
      "cid:97944"
     ],
     [
      "2(3H)-Benzofuranon",
      "cid:68382"
     ],
     [
      "Heksanedial",
      "cid:70620"
     ],
     [
      "1,6-Heksanediol diakrilat",
      "cid:25644"
     ],
     [
      "2-Hidroksi-1-naftoik asit",
      "cid:16790"
     ],
     [
      "3-Hidroksi-2-naftoik asit",
      "cid:7104"
     ],
     [
      "2-Hidroksi-4-metoksi-4'-metilbenzofenon",
      "cid:71645"
     ],
     [
      "3-Hidroksibutanal",
      "cid:7897"
     ],
     [
      "2-Hidroksietil akrilat",
      "cid:13165"
     ],
     [
      "2-Hidroksietil tereftalat",
      "cid:174073"
     ],
     [
      "6β-Hidroksikortizol",
      "cid:6852390"
     ],
     [
      "1,3-İndandion",
      "cid:11815"
     ],
     [
      "1H-İnden-1-on",
      "cid:11815384"
     ],
     [
      "4-İpomeanol",
      "cid:36284"
     ],
     [
      "(-)-İrofulven",
      "cid:148189"
     ],
     [
      "İzoamil p-metoksisinamat",
      "cid:92386"
     ],
     [
      "İzobutirik anhidrit",
      "cid:7346"
     ],
     [
      "Kanrenoik asit",
      "cid:656615"
     ],
     [
      "Karbonik asit, di-2-propen-1-il ester",
      "cid:84764"
     ],
     [
      "4,4'-Karbonildiftalik anhidrit",
      "cid:75498"
     ],
     [
      "Kinalizarin",
      "cid:5004"
     ],
     [
      "Kolanik asit",
      "cid:9548797"
     ],
     [
      "Kresolftalein",
      "cid:68995"
     ],
     [
      "Laktaldehid",
      "cid:855"
     ],
     [
      "Liral",
      "cid:91604"
     ],
     [
      "Medrogeston",
      "cid:9949848"
     ],
     [
      "Mellitik asit",
      "cid:2334"
     ],
     [
      "Metakrilik anhidrit",
      "cid:12974"
     ],
     [
      "Metil glikolat",
      "cid:66774"
     ],
     [
      "Metil pivalat",
      "cid:69027"
     ],
     [
      "Metil propiolat",
      "cid:13536"
     ],
     [
      "Miboleron",
      "cid:251636"
     ],
     [
      "Nafenopin",
      "cid:19592"
     ],
     [
      "Naftalenetetrakarboksilik dianhidrid",
      "cid:6678"
     ],
     [
      "Naftalik anhidrit",
      "cid:6693"
     ],
     [
      "Nomegestrol asetat",
      "cid:91668"
     ],
     [
      "11-Nor-δ(9)-tetrahidrokanabinol-9-karboksilik asit",
      "cid:107885"
     ],
     [
      "Noretisteron asetat",
      "cid:5832"
     ],
     [
      "1-Oktenilsuksinik asit, (1E)-",
      "cid:11276246"
     ],
     [
      "Palatinoz",
      "cid:83686"
     ],
     [
      "Pamoik asit",
      "cid:8546"
     ],
     [
      "Perbenzoik asit",
      "cid:523077"
     ],
     [
      "3,4,9,10-Perilenetetrakarboksilik dianhidrid",
      "cid:67191"
     ],
     [
      "Pinakolon",
      "cid:6416"
     ],
     [
      "Pivalaldehid",
      "cid:12417"
     ],
     [
      "1,2-Propadien-1,3-dion",
      "cid:136332"
     ],
     [
      "Propil akrilat",
      "cid:13550"
     ],
     [
      "Propinal",
      "cid:12222"
     ],
     [
      "Retinol, asetat",
      "cid:638034"
     ],
     [
      "Risinelaidik asit",
      "cid:445641"
     ],
     [
      "Siklobutanekarboksilik asit",
      "cid:19494"
     ],
     [
      "Siklododekanon",
      "cid:13246"
     ],
     [
      "Siklofenil",
      "cid:2898"
     ],
     [
      "1,4-Sikloheksanedikarboksilik asit",
      "cid:14106"
     ],
     [
      "Siklopropanekarboksaldehid",
      "cid:123114"
     ],
     [
      "Siklopropanon",
      "cid:138404"
     ],
     [
      "Sinoksat",
      "cid:5373773"
     ],
     [
      "Sofalkon",
      "cid:5282219"
     ],
     [
      "Teprenon",
      "cid:5282199"
     ],
     [
      "Tereftalaldehid",
      "cid:12173"
     ],
     [
      "Tetrahidroftalik anhidrit, cis-",
      "cid:98495"
     ],
     [
      "Tetronik asit",
      "cid:521261"
     ],
     [
      "Trimelitik asit",
      "cid:10708"
     ],
     [
      "2,4,6-Trimetilbenzaldehid",
      "cid:10254"
     ],
     [
      "Trimetilolpropan triakrilat",
      "cid:27423"
     ],
     [
      "U 46619",
      "cid:5311493"
     ],
     [
      "Vinil format",
      "cid:222465"
     ],
     [
      "Vinil propanoat",
      "cid:7750"
     ],
     [
      "4-Vinilbenzoik asit",
      "cid:14098"
     ]
    ]
   },
   {
    "title": "Organofosfor bileşikleri",
    "items": [
     [
      "2-Amino-7-fosfonoheptanoik asit",
      "cid:3122"
     ],
     [
      "Ara-AMP",
      "cid:34768"
     ],
     [
      "Araktp",
      "cid:25774"
     ],
     [
      "Benfotiamin",
      "cid:3032771"
     ],
     [
      "Binap, (A+-)-",
      "cid:634876"
     ],
     [
      "1,4-Bis(difenilfosfino)bütan",
      "cid:82124"
     ],
     [
      "Bis(difenilfosfino)metan",
      "cid:74952"
     ],
     [
      "1,3-Bis(difenilfosfino)propan",
      "cid:81219"
     ],
     [
      "Bis[2-(difenilfosfino)fenil] eter",
      "cid:4285986"
     ],
     [
      "Dimetil metilfosfonat",
      "cid:12958"
     ],
     [
      "Dimetilfenilfosfin",
      "cid:69597"
     ],
     [
      "Dimetilfosfin",
      "cid:69607"
     ],
     [
      "2-Disikloheksilfosfino-2',4',6'-triizoprofilbifenil",
      "cid:11155794"
     ],
     [
      "2-Etilheksil difenil fosfat",
      "cid:14716"
     ],
     [
      "Fenilfosfin",
      "cid:12519"
     ],
     [
      "Fosfestrol",
      "cid:3032325"
     ],
     [
      "Fosforin",
      "cid:123046"
     ],
     [
      "Heksametilfosforus triamit",
      "cid:15355"
     ],
     [
      "Kgp 35348",
      "cid:107699"
     ],
     [
      "Laveson's reagent",
      "cid:87949"
     ],
     [
      "Metildifenilfosfin",
      "cid:73879"
     ],
     [
      "Metilfosfin",
      "cid:68973"
     ],
     [
      "Propilfosfonik anhidrit",
      "cid:111923"
     ],
     [
      "(2S)-2-Amino-4-fosfonobutanoik asit",
      "cid:179394"
     ],
     [
      "Selfotel",
      "cid:68736"
     ],
     [
      "Siklik ADP-riboz",
      "cid:123847"
     ],
     [
      "Skradan",
      "cid:9037"
     ],
     [
      "Tri-o-tolilfosfin",
      "cid:80271"
     ],
     [
      "Trietil fosfit",
      "cid:31215"
     ],
     [
      "Trietil fosfonoasetat",
      "cid:13345"
     ],
     [
      "Trifenil fosfit",
      "cid:7540"
     ],
     [
      "Trimetil fosfit",
      "cid:8472"
     ],
     [
      "Trimetilfosfin",
      "cid:68983"
     ],
     [
      "Tris(2,4-di-tert-bütilfenil) fosfit",
      "cid:91601"
     ],
     [
      "Trisikloheksilfosfin",
      "cid:75806"
     ],
     [
      "Udp-galaktoz",
      "cid:18068"
     ]
    ]
   },
   {
    "title": "Organokükürt bileşikleri",
    "items": [
     [
      "Alasepril",
      "cid:71992"
     ],
     [
      "7-Amino-4-hidroksi-2-naftalenesülfonik asit",
      "cid:6868"
     ],
     [
      "2-Aminobenzenesülfonik asit",
      "cid:6926"
     ],
     [
      "3-Aminobenzenesülfonik asit",
      "cid:8474"
     ],
     [
      "S-(2-aminoetil)-L-Sistein",
      "cid:99558"
     ],
     [
      "7-Aminosefalosporanik asit",
      "cid:441328"
     ],
     [
      "Arotinolol",
      "cid:2239"
     ],
     [
      "Arzoksifen",
      "cid:179337"
     ],
     [
      "2,2'-Azino-di-(3-etilbenzotiyazolin)-6-sülfonik asit",
      "cid:5464076"
     ],
     [
      "1,4-Benzeneditiyol",
      "cid:4691729"
     ],
     [
      "Benzo(k)tiyofen",
      "cid:136081"
     ],
     [
      "1,2,3-Benzotiyadiazol",
      "cid:67505"
     ],
     [
      "2,1,3-Benzotiyadiazol",
      "cid:67502"
     ],
     [
      "Bisindolilmaleimit IX",
      "cid:5083"
     ],
     [
      "Burimamit",
      "cid:3032915"
     ],
     [
      "1,4-Bütan sulton",
      "cid:15411"
     ],
     [
      "tert-Bütanesülfinamit",
      "cid:3382465"
     ],
     [
      "tert-Bütil merkaptan",
      "cid:6387"
     ],
     [
      "Dalsetrapib",
      "cid:6918540"
     ],
     [
      "Dekspramipeksol",
      "cid:59868"
     ],
     [
      "Di((2H3)metil) sulfoksid",
      "cid:75151"
     ],
     [
      "Diazald",
      "cid:6628"
     ],
     [
      "Dietil sülfoksid",
      "cid:6263"
     ],
     [
      "Difeniltiyurea",
      "cid:700999"
     ],
     [
      "Diksantogen",
      "cid:10404"
     ],
     [
      "2,3-Dimerkapto-1-propanesülfonik asit",
      "cid:6321"
     ],
     [
      "Dimetil sülfat",
      "cid:6497"
     ],
     [
      "3-(Dimetilamino)propil karbamimidotiyoat",
      "cid:3077"
     ],
     [
      "1,3-Ditiyol",
      "cid:5316944"
     ],
     [
      "1,3-Ditiyolan",
      "cid:20970"
     ],
     [
      "Dosulepin",
      "cid:3155"
     ],
     [
      "E-4031",
      "cid:3185"
     ],
     [
      "Edans",
      "cid:92329"
     ],
     [
      "Elesklomol",
      "cid:300471"
     ],
     [
      "Epalrestat",
      "cid:1549120"
     ],
     [
      "Epitiostanol",
      "cid:443935"
     ],
     [
      "3,4-Etilenedioksitiyofen",
      "cid:4421864"
     ],
     [
      "Etokszolamit",
      "cid:3295"
     ],
     [
      "Fenoksatiin",
      "cid:9217"
     ],
     [
      "Glimidin",
      "cid:9565"
     ],
     [
      "H asit",
      "cid:7009"
     ],
     [
      "Hikanton",
      "cid:3634"
     ],
     [
      "L-Homosisteik asit",
      "cid:177491"
     ],
     [
      "İbutilid",
      "cid:60753"
     ],
     [
      "İguratimod",
      "cid:124246"
     ],
     [
      "İmpromidin",
      "cid:41376"
     ],
     [
      "4-İzopropiltiyoksanton",
      "cid:158403"
     ],
     [
      "İzotiyazolin-3-on",
      "cid:96917"
     ],
     [
      "Kgnlkvksvnsdg-uhffaoisa-N",
      "cid:66577035"
     ],
     [
      "Klazosentan",
      "cid:6433095"
     ],
     [
      "3-((3-Kolamidopropil)dimetilamonio)-1-propanesülfonat",
      "cid:107670"
     ],
     [
      "Krezol kırmızısı",
      "cid:73013"
     ],
     [
      "Kromotropik asit",
      "cid:67221"
     ],
     [
      "Lukanton",
      "cid:10180"
     ],
     [
      "Luseogliflozin",
      "cid:11988953"
     ],
     [
      "Mepitiostan",
      "cid:9909202"
     ],
     [
      "2-Merkaptoimidazol",
      "cid:1201386"
     ],
     [
      "Mesulergin",
      "cid:68848"
     ],
     [
      "Metanesülfonamit",
      "cid:72879"
     ],
     [
      "Metanesülfonik anhidrit",
      "cid:81560"
     ],
     [
      "Metanetiyoik S-asit",
      "cid:519335"
     ],
     [
      "Metil fenil sülfoksid",
      "cid:14516"
     ],
     [
      "4-Metilbenzenetiyol",
      "cid:7811"
     ],
     [
      "Metiyotepin",
      "cid:4106"
     ],
     [
      "Morantel",
      "cid:5353792"
     ],
     [
      "1,5-Naftalenedisülfonik asit",
      "cid:6666"
     ],
     [
      "1-Naftalenetiyol",
      "cid:68259"
     ],
     [
      "α-Naftiltiyurea",
      "cid:736366"
     ],
     [
      "4-Nitrobenzenetiyol",
      "cid:15809"
     ],
     [
      "S-Nitroso-N-asetilpenisilamin",
      "cid:6603945"
     ],
     [
      "Nolatreksed",
      "cid:135400184"
     ],
     [
      "1,4-Oksatiyan",
      "cid:27596"
     ],
     [
      "1,3-Oksatiyolan",
      "cid:65092"
     ],
     [
      "Omapatrilat",
      "cid:656629"
     ],
     [
      "Perisiazin",
      "cid:4747"
     ],
     [
      "Pivampisilin",
      "cid:33478"
     ],
     [
      "Propisilin",
      "cid:92879"
     ],
     [
      "Prosistein",
      "cid:72390"
     ],
     [
      "Sefaloglisin",
      "cid:19150"
     ],
     [
      "Sefkinom",
      "cid:5464355"
     ],
     [
      "Sefozopran",
      "cid:9571080"
     ],
     [
      "Sefpiramit",
      "cid:636405"
     ],
     [
      "Seftobiprol",
      "cid:135413542"
     ],
     [
      "Sefuroksim aksetil",
      "cid:6321416"
     ],
     [
      "Siklasilin",
      "cid:19003"
     ],
     [
      "Sikloheksanetiyol",
      "cid:15290"
     ],
     [
      "Simetrin",
      "cid:13905"
     ],
     [
      "Sinanserin",
      "cid:5475158"
     ],
     [
      "Siyamemazin",
      "cid:62865"
     ],
     [
      "Sülfamoksol",
      "cid:12894"
     ],
     [
      "3-Sülfolen",
      "cid:6498"
     ],
     [
      "Sülfonmetan",
      "cid:8262"
     ],
     [
      "Sülfur disiyanid",
      "cid:136447"
     ],
     [
      "SYBR green I",
      "cid:10436340"
     ],
     [
      "Teneligliptin",
      "cid:11949652"
     ],
     [
      "Tertatolol",
      "cid:36920"
     ],
     [
      "Tesaglitazar",
      "cid:208901"
     ],
     [
      "Tetrametilenedisülfotetramin",
      "cid:64148"
     ],
     [
      "Tetrametiltiyuram monosülfid",
      "cid:7347"
     ],
     [
      "Tiamulin",
      "cid:656958"
     ],
     [
      "Tideglusib",
      "cid:11313622"
     ],
     [
      "Tiksokortol pivalat",
      "cid:15052414"
     ],
     [
      "Tiyan",
      "cid:15367"
     ],
     [
      "Tiyantren",
      "cid:7109"
     ],
     [
      "1,3-Tiyazepin",
      "cid:12444277"
     ],
     [
      "Tiyetan",
      "cid:9251"
     ],
     [
      "4,4'-Tiyodianilin",
      "cid:8765"
     ],
     [
      "Tiyoformaldehid",
      "cid:79115"
     ],
     [
      "Tiyoindigo red B",
      "cid:5378456"
     ],
     [
      "Tiyokarbohidrazid",
      "cid:2724189"
     ],
     [
      "1,1'-Tiyokarbonildiimidazol",
      "cid:80264"
     ],
     [
      "Tiyokrom",
      "cid:66706"
     ],
     [
      "Tiyopiran",
      "cid:640539"
     ],
     [
      "Tiyopirilyum",
      "cid:11344401"
     ],
     [
      "Tiyoproperazin",
      "cid:9429"
     ],
     [
      "4-Tiyurasil",
      "cid:2734394"
     ],
     [
      "Tiyurea dioksit",
      "cid:61274"
     ],
     [
      "Toluen-3,4-ditiyol",
      "cid:10334"
     ],
     [
      "P-Toluenesülfonilhidrazid",
      "cid:15303"
     ],
     [
      "Tosilmetil izosiyanid",
      "cid:161915"
     ],
     [
      "Tozasertib",
      "cid:5494449"
     ],
     [
      "Triapin",
      "cid:9571836"
     ],
     [
      "N-Tris(hidroksimetil)metil-2-aminoetanesülfonik asit",
      "cid:81831"
     ],
     [
      "Tritiyosiyanurik asit",
      "cid:1268121"
     ],
     [
      "Ulotaront",
      "cid:89532783"
     ],
     [
      "Zibotentan",
      "cid:9910224"
     ]
    ]
   },
   {
    "title": "Organometalik ve organoelement bileşikleri",
    "items": [
     [
      "Aliltrimetilsilan",
      "cid:69808"
     ],
     [
      "(3-Aminopropil)trietoksisilan",
      "cid:13521"
     ],
     [
      "Azidotrimetilsilan",
      "cid:78378"
     ],
     [
      "Dekametiltetrasiloksan",
      "cid:8852"
     ],
     [
      "Dietoksidimetilsilan",
      "cid:62322"
     ],
     [
      "Dimetoksidimetilsilan",
      "cid:66187"
     ],
     [
      "Disilatiyan, 1,1,1,3,3,3-heksametil-",
      "cid:76920"
     ],
     [
      "1,3-Diviniltetrametildisiloksan",
      "cid:75819"
     ],
     [
      "Drometrizol trisiloksan",
      "cid:9848888"
     ],
     [
      "Fenilsilan",
      "cid:12752"
     ],
     [
      "Heksametildisilan",
      "cid:74057"
     ],
     [
      "Heksametildisilazan",
      "cid:13838"
     ],
     [
      "Metiltrimetoksisilan",
      "cid:14456"
     ],
     [
      "Oktametilsiklotetrasiloksan",
      "cid:11169"
     ],
     [
      "Silan, eteniltrimetil-",
      "cid:79102"
     ],
     [
      "Silan, tris(1-metiletil)-",
      "cid:138754"
     ],
     [
      "Siletan",
      "cid:70434"
     ],
     [
      "Silisyum karbür",
      "cid:9863"
     ],
     [
      "Skembl58777",
      "cid:66185"
     ],
     [
      "Tetrametilsilan",
      "cid:6396"
     ],
     [
      "Tetrametoksisilan",
      "cid:12682"
     ],
     [
      "Tetretoksisilan",
      "cid:6517"
     ],
     [
      "Trietilsilan",
      "cid:12052"
     ],
     [
      "Trietoksisilan",
      "cid:13830"
     ],
     [
      "Trifenilsilan",
      "cid:69922"
     ],
     [
      "Trimetilsilan",
      "cid:70435"
     ],
     [
      "Trimetilsilanol",
      "cid:66110"
     ],
     [
      "Trimetilsilil siyanür",
      "cid:82115"
     ],
     [
      "Trimetilsililasetilen",
      "cid:66111"
     ],
     [
      "Trimetilsilildiazometan",
      "cid:167693"
     ],
     [
      "Trimetoksisilan",
      "cid:17215"
     ],
     [
      "Vinilsilan",
      "cid:81714"
     ],
     [
      "Viniltrietoksisilan",
      "cid:6516"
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
      "β-Alanilhistidin",
      "cid:9369"
     ],
     [
      "Alanin, 3-antraniloil-, DL-",
      "cid:846"
     ],
     [
      "3-(alilsulfinil)-L-Alanin",
      "cid:87310"
     ],
     [
      "Alofanik asit",
      "cid:150833"
     ],
     [
      "Aloizolösin, DL-",
      "cid:99288"
     ],
     [
      "α-AMINO-3-HYDROXY-5-METHYL-4-ISOXAZOLEPROPIONIC asit",
      "cid:1221"
     ],
     [
      "2-Amino-4-oksopentanoik asit",
      "cid:423"
     ],
     [
      "4-Amino-5-okso-pentanoik asit",
      "cid:742"
     ],
     [
      "α-Aminoadipik asit",
      "cid:469"
     ],
     [
      "2-((2-Aminoasetil)amino)-3-fenilpropanoik asit",
      "cid:97415"
     ],
     [
      "β-Aminobutirik asit",
      "cid:10932"
     ],
     [
      "β-Aminoizobutirik asit",
      "cid:64956"
     ],
     [
      "6-Aminopenisilanik asit",
      "cid:11082"
     ],
     [
      "5-Aminovalerik asit",
      "cid:138"
     ],
     [
      "Asetil-DL-karnitin",
      "cid:1"
     ],
     [
      "N-Asetil-DL-sistein",
      "cid:581"
     ],
     [
      "N-Asetil-L-lizin",
      "cid:92907"
     ],
     [
      "N-Asetil-L-metiyonin",
      "cid:448580"
     ],
     [
      "N-Asetil-muramik asit",
      "cid:5462244"
     ],
     [
      "N-Asetilaspartat",
      "cid:65065"
     ],
     [
      "N-Asetilaspartilglutamik asit",
      "cid:188803"
     ],
     [
      "Asetilglizin",
      "cid:10972"
     ],
     [
      "Asn-asn",
      "cid:16122514"
     ],
     [
      "Asn-gli",
      "cid:9899050"
     ],
     [
      "Asparajin",
      "cid:236"
     ],
     [
      "D-Azaserin",
      "cid:830"
     ],
     [
      "Azetidinekarboksilik asit",
      "cid:17288"
     ],
     [
      "Biositin",
      "cid:83814"
     ],
     [
      "Bis(sülfosuksinimidil) suberat",
      "cid:123854"
     ],
     [
      "tert-Bütil karbamat",
      "cid:77922"
     ],
     [
      "Di(süksinimido) karbonat",
      "cid:676246"
     ],
     [
      "2,4-Diaminobutirik asit",
      "cid:470"
     ],
     [
      "Diaminopimelik asit",
      "cid:865"
     ],
     [
      "Dietilaminoetil metakrilat",
      "cid:61012"
     ],
     [
      "4-(Dimetilamino)benzoik asit",
      "cid:12092"
     ],
     [
      "(Dimetilamino)etil metakrilat",
      "cid:17869"
     ],
     [
      "4-Dimetilaminoazobenzen-4'-karboksilik asit",
      "cid:22650"
     ],
     [
      "3,5-Dinitrosalisilik asit",
      "cid:11873"
     ],
     [
      "5,5'-Ditiyobis(2-nitrobenzoik asit)",
      "cid:6254"
     ],
     [
      "DL-5-Hidroksilizin",
      "cid:1029"
     ],
     [
      "DL-Alanil-DL-alanin",
      "cid:601"
     ],
     [
      "DL-Arginin",
      "cid:232"
     ],
     [
      "DL-Dopa",
      "cid:836"
     ],
     [
      "DL-Etiyonin",
      "cid:6205"
     ],
     [
      "DL-Histidin",
      "cid:773"
     ],
     [
      "DL-Lö-DL-tir",
      "cid:273262"
     ],
     [
      "DL-Norvalin",
      "cid:824"
     ],
     [
      "DL-Sisteik asit",
      "cid:25701"
     ],
     [
      "DL-Sistein",
      "cid:594"
     ],
     [
      "DL-Tirozin",
      "cid:1153"
     ],
     [
      "Dl-triptofan",
      "cid:1148"
     ],
     [
      "N-Dodesil-N-metilglizin",
      "cid:61426"
     ],
     [
      "Dota",
      "cid:121841"
     ],
     [
      "(E)-Metomil",
      "cid:5353758"
     ],
     [
      "Epitiyenamisin",
      "cid:124000"
     ],
     [
      "Etil N-etoksikarboniliminokarbamat",
      "cid:220568"
     ],
     [
      "Etil siyanoakrilat",
      "cid:81530"
     ],
     [
      "2-Etoksi-1-(etoksikarbonil)-1,2-dihidrokinolin",
      "cid:27833"
     ],
     [
      "4-Etoksimetilen-2-fenil-2-oksazolin-5-on",
      "cid:27435"
     ],
     [
      "Fenil karbamat",
      "cid:69322"
     ],
     [
      "N-Fenilantranilik asit",
      "cid:4386"
     ],
     [
      "N-Fenilglizin",
      "cid:66025"
     ],
     [
      "Fenklonin",
      "cid:4652"
     ],
     [
      "Fluoroorotik asit",
      "cid:69711"
     ],
     [
      "Formilglizin",
      "cid:75606"
     ],
     [
      "Fusarik asit",
      "cid:3442"
     ],
     [
      "Gabeksat",
      "cid:3447"
     ],
     [
      "N-Glikolil-nöraminik asit",
      "cid:440001"
     ],
     [
      "N-Glisil-DL-prolin",
      "cid:79101"
     ],
     [
      "Glisil-L-asparagin",
      "cid:99282"
     ],
     [
      "Glisil-L-lösin",
      "cid:92843"
     ],
     [
      "Glisil-L-prolin",
      "cid:3013625"
     ],
     [
      "N-Glisilalanin",
      "cid:98153"
     ],
     [
      "Glisilglisilglizin",
      "cid:11161"
     ],
     [
      "Glizin etil ester",
      "cid:12176"
     ],
     [
      "Glizin metil ester",
      "cid:69221"
     ],
     [
      "D-Glutamin",
      "cid:145815"
     ],
     [
      "2(3H)-Benzoksazolon",
      "cid:6043"
     ],
     [
      "2-(5-Hidroksi-1H-indol-2-il)asetik asit",
      "cid:15919788"
     ],
     [
      "1-Hidroksi-DL-prolin",
      "cid:269023"
     ],
     [
      "cis-4-Hidroksi-L-prolin",
      "cid:440015"
     ],
     [
      "Hidroksietiletilenediaminetriasetik asit",
      "cid:8773"
     ],
     [
      "N-(4-Hidroksifenil)glizin",
      "cid:67149"
     ],
     [
      "5-Hidroksiindoleasetik asit",
      "cid:1826"
     ],
     [
      "3-Hidroksikinurenin",
      "cid:89"
     ],
     [
      "Hidroksilamin,O-asetil-",
      "cid:177069"
     ],
     [
      "L-Hidroksilizin",
      "cid:3032849"
     ],
     [
      "N-Hidroksisuksinimit suberik asit ester",
      "cid:100658"
     ],
     [
      "Homoserin lakton",
      "cid:73509"
     ],
     [
      "(+-)-Homosistein",
      "cid:778"
     ],
     [
      "L-Homosistin",
      "cid:439579"
     ],
     [
      "Humik asit",
      "cid:90472028"
     ],
     [
      "İndoksil asetat",
      "cid:11841"
     ],
     [
      "İndol-2-karboksilik asit",
      "cid:72899"
     ],
     [
      "İndol-3-karboksilik asit",
      "cid:69867"
     ],
     [
      "İndol-3-piruvik asit",
      "cid:803"
     ],
     [
      "2-İndolilasetik asit",
      "cid:4371752"
     ],
     [
      "3-İyodo-L-tirozin",
      "cid:439744"
     ],
     [
      "Karbamik asit, (asetiloksi)fenil-, 1-metiletil ester",
      "cid:20186"
     ],
     [
      "Karbonokloridik asit, 4-nitrofenil ester",
      "cid:82129"
     ],
     [
      "Kloniksin",
      "cid:28718"
     ],
     [
      "Ksanturenik asit",
      "cid:5699"
     ],
     [
      "L-Lantiyonin",
      "cid:98504"
     ],
     [
      "Lauroilsarkozin",
      "cid:7348"
     ],
     [
      "Lö-f",
      "cid:6992310"
     ],
     [
      "Metil karbamat",
      "cid:11722"
     ],
     [
      "5-Metil-1H-pirazol-3-karboksilik asit",
      "cid:9822"
     ],
     [
      "N-metil-D-aspartik asit",
      "cid:22880"
     ],
     [
      "1-Metil-L-histidin",
      "cid:92105"
     ],
     [
      "(-)-S-Metil-L-sistein",
      "cid:24417"
     ],
     [
      "N-Metil-L-valin",
      "cid:444080"
     ],
     [
      "Metil-lizin",
      "cid:7010497"
     ],
     [
      "Metiyonin sülfoksid",
      "cid:158980"
     ],
     [
      "Metiyonin sülfoksid, DL-",
      "cid:847"
     ],
     [
      "Mitomisin C, N-metil-",
      "cid:244989"
     ],
     [
      "Nepsilon-(karboksimetil)lizin",
      "cid:123800"
     ],
     [
      "2-Nitrobenzoik asit",
      "cid:11087"
     ],
     [
      "4-Nitrobenzoik asit",
      "cid:6108"
     ],
     [
      "4-Nitrofenil asetat",
      "cid:13243"
     ],
     [
      "4-Nitrofenil bütirat",
      "cid:75834"
     ],
     [
      "3-Nitropropionik asit",
      "cid:1678"
     ],
     [
      "β-Nöraminik asit",
      "cid:513472"
     ],
     [
      "Npb",
      "cid:4549"
     ],
     [
      "1H-(1,2,4)Oksadiazolo(4,3-a)kinoksalin-1-on",
      "cid:1456"
     ],
     [
      "2-Oksazolidinon",
      "cid:73949"
     ],
     [
      "2-Pirazinekarboksilik asit",
      "cid:1047"
     ],
     [
      "Pirazosülfuron-etil",
      "cid:91750"
     ],
     [
      "Piroglutamat, (+)-",
      "cid:9855476"
     ],
     [
      "Pirol-2-karboksilik asit",
      "cid:12473"
     ],
     [
      "(R)-S-Adenosil-L-metiyonin zviterion",
      "cid:34756"
     ],
     [
      "RGD (arg-gli-asp) peptides",
      "cid:3328704"
     ],
     [
      "L-Sistatiyonin",
      "cid:439258"
     ],
     [
      "Sistatiyonin",
      "cid:834"
     ],
     [
      "L-Sisteinilglizin",
      "cid:439498"
     ],
     [
      "Sitrulin, (+-)-",
      "cid:833"
     ],
     [
      "α-Siyano-4-hidroksisinamik asit",
      "cid:2102"
     ],
     [
      "Siyanoakrilik asit",
      "cid:27488"
     ],
     [
      "Streptokinaz",
      "cid:9815560"
     ],
     [
      "N-Süksinimidil 3-(2-piridilditiyo)propionat",
      "cid:100682"
     ],
     [
      "Süksinimidil 4-(N-maleimidometil)sikloheksanekarboksilat",
      "cid:125175"
     ],
     [
      "Timonasik",
      "cid:9934"
     ],
     [
      "Tirozin lösin dipeptid",
      "cid:4466134"
     ],
     [
      "1,4,7-Triazasiklononan-N,N',N''-triasetik asit",
      "cid:124326"
     ],
     [
      "Trizin",
      "cid:79784"
     ]
    ]
   },
   {
    "title": "Azotlu metabolitler (A–D)",
    "items": [
     [
      "A-83-01",
      "cid:16218924"
     ],
     [
      "Abts",
      "cid:35688"
     ],
     [
      "N-ACETYL-β-D-GLUCOSAMINE",
      "cid:24139"
     ],
     [
      "S-Adenosil-L-metiyonin",
      "cid:24762165"
     ],
     [
      "Adipik dihidrazid",
      "cid:66117"
     ],
     [
      "Adiponitril",
      "cid:8128"
     ],
     [
      "(+-)-Adrenalin",
      "cid:838"
     ],
     [
      "Akarbosum",
      "cid:441184"
     ],
     [
      "Akridon",
      "cid:2015"
     ],
     [
      "2-Akrilamido-2-metil-1-propanesülfonik asit",
      "cid:65360"
     ],
     [
      "Alilamin",
      "cid:7853"
     ],
     [
      "Alisertib",
      "cid:24771867"
     ],
     [
      "Aloksazin",
      "cid:5372720"
     ],
     [
      "(-)-Amfetamin",
      "cid:32893"
     ],
     [
      "4-Amino-1-bütanol",
      "cid:25868"
     ],
     [
      "2-Amino-1-bütanol",
      "cid:22129"
     ],
     [
      "4-Amino-1-pentofuranosil-2(1H)-pirimidinon",
      "cid:596"
     ],
     [
      "4-Amino-1,2,3-triazol",
      "cid:12295187"
     ],
     [
      "2-Amino-2-metil-1-propanol",
      "cid:11807"
     ],
     [
      "2-Amino-2-metil-1,3-propanediol",
      "cid:1531"
     ],
     [
      "2-Amino-3-metilimidazo(4,5-f)kinolin",
      "cid:53462"
     ],
     [
      "2-Amino-3-sülfanilpropanal",
      "cid:19900077"
     ],
     [
      "2-Amino-4,6-dikloropirimidin-5-karboksaldehid",
      "cid:265546"
     ],
     [
      "2-Amino-6H-purin-6,8(9H)-dion",
      "cid:135498233"
     ],
     [
      "9-Aminoakridin",
      "cid:7019"
     ],
     [
      "4-Aminoantipirin",
      "cid:2151"
     ],
     [
      "Aminoasetaldehid",
      "cid:363"
     ],
     [
      "P-aminoasetofenon",
      "cid:7468"
     ],
     [
      "Aminoasetonitril",
      "cid:10901"
     ],
     [
      "3-Aminobenzamit",
      "cid:1645"
     ],
     [
      "4-Aminobenzoat",
      "cid:4876"
     ],
     [
      "4-Aminobifenil",
      "cid:7102"
     ],
     [
      "2-Aminobifenil",
      "cid:7015"
     ],
     [
      "α-(1-aminoetil)-3-Hidroksibenzenemetanol",
      "cid:4087"
     ],
     [
      "(2-Aminoetil)izotiyurea",
      "cid:2039"
     ],
     [
      "3-Aminofenol",
      "cid:11568"
     ],
     [
      "2-Aminofluoren",
      "cid:1539"
     ],
     [
      "2-Aminoimidazol",
      "cid:82140"
     ],
     [
      "8-Aminokinolin",
      "cid:11359"
     ],
     [
      "4-Aminokinolin",
      "cid:68476"
     ],
     [
      "2-Aminokinolin",
      "cid:11379"
     ],
     [
      "6-Aminonikotinamit",
      "cid:9500"
     ],
     [
      "1-Aminopiperidin",
      "cid:16658"
     ],
     [
      "2-Aminopirimidin",
      "cid:7978"
     ],
     [
      "Aminopropanol",
      "cid:5256658"
     ],
     [
      "3-Aminopropionitril",
      "cid:1647"
     ],
     [
      "2-Aminopurin",
      "cid:9955"
     ],
     [
      "4-Aminotiyofenol",
      "cid:14510"
     ],
     [
      "Aminotiyol",
      "cid:15764428"
     ],
     [
      "(+-)-Anabazin",
      "cid:2181"
     ],
     [
      "Anazolen",
      "cid:19732"
     ],
     [
      "P-Anisidin",
      "cid:7732"
     ],
     [
      "Antranilamit",
      "cid:6942"
     ],
     [
      "Aristolokik asit",
      "cid:2236"
     ],
     [
      "Asetaldehid amonia",
      "cid:522583"
     ],
     [
      "Asetaldehid oksim, (1E)-",
      "cid:5324279"
     ],
     [
      "Asetamidin",
      "cid:67171"
     ],
     [
      "2-Asetamido-2-deoksiheksoz",
      "cid:343911"
     ],
     [
      "N-Asetil-heksosamin",
      "cid:899"
     ],
     [
      "Asetimidokinon",
      "cid:39763"
     ],
     [
      "Asetohidrazid",
      "cid:14039"
     ],
     [
      "Aseton siyanohidrin",
      "cid:6406"
     ],
     [
      "Aseton, oksim",
      "cid:67180"
     ],
     [
      "Asimetrik dimetil hidrazin",
      "cid:5976"
     ],
     [
      "[(Azanyumilasetil)amino]asetat",
      "cid:1548897"
     ],
     [
      "2-Azanyumilpropanoat",
      "cid:57383916"
     ],
     [
      "Azasetron",
      "cid:2264"
     ],
     [
      "2-Azetidinon",
      "cid:136721"
     ],
     [
      "Azobisizobutironitril",
      "cid:6547"
     ],
     [
      "Azoksimetan",
      "cid:33184"
     ],
     [
      "Azoles",
      "cid:699591"
     ],
     [
      "Benzanilid",
      "cid:7168"
     ],
     [
      "1H-1-Benzazepin",
      "cid:15559658"
     ],
     [
      "Benzeneasetamit",
      "cid:7680"
     ],
     [
      "Benzenesülfonamit",
      "cid:7370"
     ],
     [
      "Benzhidrilamin",
      "cid:7036"
     ],
     [
      "Benzidin",
      "cid:7111"
     ],
     [
      "1-Benzilpiperazin",
      "cid:75994"
     ],
     [
      "1,2-Benzizoksazol",
      "cid:71073"
     ],
     [
      "Benzizotiyazol",
      "cid:9225"
     ],
     [
      "Benzo(d)tiyazol-2-amin",
      "cid:8706"
     ],
     [
      "1H-1,4-Benzodiazepin",
      "cid:148431"
     ],
     [
      "Benzohidroksamik asit",
      "cid:10313"
     ],
     [
      "Benzoilhidrazin",
      "cid:11955"
     ],
     [
      "2,1,3-Benzoksadiazol",
      "cid:67501"
     ],
     [
      "2H-1,2-Benzoksazin-3(4H)-on",
      "cid:19937448"
     ],
     [
      "1,2-Benzotiyazepin",
      "cid:17929084"
     ],
     [
      "Benzotiyazolon",
      "cid:13625"
     ],
     [
      "1H-Benzotriazol",
      "cid:7220"
     ],
     [
      "Beta-Karbolin",
      "cid:64961"
     ],
     [
      "4,4'-Bipiridin",
      "cid:11107"
     ],
     [
      "Bis(3-aminopropil)amin",
      "cid:5942"
     ],
     [
      "Bis(dimetilaminoetil) eter",
      "cid:18204"
     ],
     [
      "Bis(trifluorometan)sülfonimit",
      "cid:157857"
     ],
     [
      "Bistris",
      "cid:81462"
     ],
     [
      "2-Bromopiridin",
      "cid:7973"
     ],
     [
      "Bütan-1,1-diamin",
      "cid:15148285"
     ],
     [
      "2,3-Bütanediamion, 2,3-dimetil-",
      "cid:123390"
     ],
     [
      "5-Bütil-2-metilpiridin",
      "cid:69704"
     ],
     [
      "N-Bütil-N-(4-hidroksibutil)nitrosamin",
      "cid:19665"
     ],
     [
      "Bütironitril",
      "cid:8008"
     ],
     [
      "Dansil klorür",
      "cid:11801"
     ],
     [
      "1-Deoksi-1-(metilamino)heksitol",
      "cid:4049"
     ],
     [
      "2'-Deoksikoformisin",
      "cid:4739"
     ],
     [
      "Desilamin",
      "cid:8916"
     ],
     [
      "2,4-Di-tert-bütil-6-(5-kloro-2H-benzotriazol-2-il)fenol",
      "cid:77470"
     ],
     [
      "Diakrilamit",
      "cid:88612"
     ],
     [
      "Dialilamin",
      "cid:31279"
     ],
     [
      "3,3'-Diaminobenzidin",
      "cid:7071"
     ],
     [
      "4,4-Diaminodifenilmetan",
      "cid:7577"
     ],
     [
      "1,5-Diaminonaftalen",
      "cid:16720"
     ],
     [
      "2,3-Diaminonaftalen",
      "cid:69872"
     ],
     [
      "2,4-Diaminopirimidin",
      "cid:67431"
     ],
     [
      "2,6-Diaminopurin",
      "cid:30976"
     ],
     [
      "1,2-Diaminosikloheksan",
      "cid:4610"
     ],
     [
      "2,4-Diaminotoluen",
      "cid:7261"
     ],
     [
      "2,6-Diaminotoluen",
      "cid:13205"
     ],
     [
      "Diaza-18-krovn-6",
      "cid:72805"
     ],
     [
      "2,2'-Diazenediilbis(2-metilpropanimidamit)",
      "cid:1969"
     ],
     [
      "Diazepin",
      "cid:166734"
     ],
     [
      "Diazometan",
      "cid:9550"
     ],
     [
      "Dibutilamin",
      "cid:8148"
     ],
     [
      "N,N-Dietil-p-fenilenediamin",
      "cid:7120"
     ],
     [
      "N,N-Dietilanilin",
      "cid:7061"
     ],
     [
      "Dietilenetriamin",
      "cid:8111"
     ],
     [
      "Dietiletanolamin",
      "cid:7497"
     ],
     [
      "Difenilkarbazid",
      "cid:8789"
     ],
     [
      "2,3-Dihidro-1H-1,2,3-triazol",
      "cid:20746465"
     ],
     [
      "3,9-Dihidro-9-metil-1H-purin-2,6-dion",
      "cid:70975"
     ],
     [
      "1,2-Dihidroizokinolin",
      "cid:422511"
     ],
     [
      "1,2-Dihidrokinolin",
      "cid:5231402"
     ],
     [
      "1,4-Dihidroksi-2,2,6,6-tetrametilpiperidin",
      "cid:5395"
     ],
     [
      "5,6-Dihidroksiindol",
      "cid:114683"
     ],
     [
      "2,3-Dihidroksipiridin",
      "cid:28115"
     ],
     [
      "2,4-Dihidroksitiyazol",
      "cid:542717"
     ],
     [
      "1,4-Dihidropiridin",
      "cid:104822"
     ],
     [
      "2,3-Dihidropiridin",
      "cid:13347754"
     ],
     [
      "3,4-Dihidropiridin",
      "cid:14550603"
     ],
     [
      "Diimin",
      "cid:123195"
     ],
     [
      "Diizopropanolamin",
      "cid:8086"
     ],
     [
      "Diizopropilamin",
      "cid:7912"
     ],
     [
      "Diizopropiletilamin",
      "cid:81531"
     ],
     [
      "3,3'-Dikloro-4,4'-diaminodifenilmetan",
      "cid:7543"
     ],
     [
      "3,4-Dikloroanilin",
      "cid:7257"
     ],
     [
      "2-(2,4-diklorofenoksi)-N-(2-Sülfaniletil)asetamit",
      "cid:448572"
     ],
     [
      "Diklorofenol indofenol",
      "cid:13726"
     ],
     [
      "Dimetil suberimidat",
      "cid:34750"
     ],
     [
      "5,5-Dimetil-1-pirolin N-oksit",
      "cid:1774"
     ],
     [
      "5-(3,3-dimetil-1-triazenil)-1H-İmidazol-4-karboksamit",
      "cid:2942"
     ],
     [
      "1,1-Dimetil-2-tiyurea",
      "cid:3034192"
     ],
     [
      "N,N-Dimetil-4-nitrosoanilin",
      "cid:8749"
     ],
     [
      "N,N-Dimetil-p-fenilenediamin",
      "cid:7472"
     ]
    ]
   },
   {
    "title": "Azotlu metabolitler (D–İ)",
    "items": [
     [
      "Dimetil-p-toluidin",
      "cid:7471"
     ],
     [
      "N,N-Dimetilakrilamit",
      "cid:17587"
     ],
     [
      "Dimetilaminobenzaldehit",
      "cid:7479"
     ],
     [
      "2-Dimetilaminopiridin",
      "cid:21885"
     ],
     [
      "2,3-Dimetilanilin",
      "cid:6893"
     ],
     [
      "2,6-Dimetilanilin",
      "cid:6896"
     ],
     [
      "N,N-Dimetilbenzilamin",
      "cid:7681"
     ],
     [
      "Dimetiletilamin",
      "cid:11723"
     ],
     [
      "N,N-Dimetiletilenediamin",
      "cid:66053"
     ],
     [
      "Dimetilformamit dimetil asetal",
      "cid:78373"
     ],
     [
      "1,2-Dimetilhidrazin",
      "cid:1322"
     ],
     [
      "1,2-Dimetilimidazol",
      "cid:15617"
     ],
     [
      "3,5-Dimetilpirazol",
      "cid:6210"
     ],
     [
      "2,5-Dimetilpiridin",
      "cid:11526"
     ],
     [
      "N,N-Dimetilurea",
      "cid:11737"
     ],
     [
      "2,5-Dimetoksi-4-iyodoamfetamin",
      "cid:1229"
     ],
     [
      "2,4-Dinitro-1-naftol",
      "cid:11802"
     ],
     [
      "1,2-Dinitrobenzen",
      "cid:10707"
     ],
     [
      "(2,4-Dinitrofenil)hidrazin",
      "cid:3772977"
     ],
     [
      "2,3-Dinitrofenol",
      "cid:6191"
     ],
     [
      "3,5-Dinitrofenol",
      "cid:11459"
     ],
     [
      "Dinitrofluorobenzen",
      "cid:6264"
     ],
     [
      "2,4-Dinitrotoluen",
      "cid:8461"
     ],
     [
      "2,3-Dinitrotoluen",
      "cid:11761"
     ],
     [
      "2,6-Dinitrotoluen",
      "cid:11813"
     ],
     [
      "Dipikrilamin",
      "cid:8576"
     ],
     [
      "2,2'-Dipiridil disülfür",
      "cid:65093"
     ],
     [
      "Dipropilamin",
      "cid:8902"
     ],
     [
      "Disikloheksilamin",
      "cid:7582"
     ],
     [
      "Disikloheksilkarbodiimit",
      "cid:10868"
     ],
     [
      "Disiyandiamid",
      "cid:10005"
     ],
     [
      "Ditiyooksamit",
      "cid:2777982"
     ],
     [
      "DL-Efedrin",
      "cid:5032"
     ],
     [
      "DL-Sikloserin",
      "cid:401"
     ],
     [
      "Dodekanamit",
      "cid:14256"
     ],
     [
      "Dodesilamin",
      "cid:13583"
     ],
     [
      "EGFR inhibitörü",
      "cid:9549299"
     ],
     [
      "Eipa",
      "cid:1795"
     ],
     [
      "Eleksakaftor",
      "cid:134587348"
     ],
     [
      "Endostatin",
      "cid:187888"
     ],
     [
      "Enterobaktin",
      "cid:34231"
     ],
     [
      "Epinin",
      "cid:4382"
     ],
     [
      "Etil izosiyanat",
      "cid:8022"
     ],
     [
      "2-Etil-2-oksazolin",
      "cid:66412"
     ],
     [
      "N-Etil-2-pirolidon",
      "cid:17595"
     ],
     [
      "1-Etil-3-(3'-dimetilaminopropil)karbodiimit",
      "cid:15908"
     ],
     [
      "N-Etil-N-nitrosurea",
      "cid:12967"
     ],
     [
      "2-(Etilamino)etanol",
      "cid:8072"
     ],
     [
      "N-Etilanilin",
      "cid:7670"
     ],
     [
      "N-Etilpiperidin",
      "cid:13007"
     ],
     [
      "Etilurea",
      "cid:12254"
     ],
     [
      "Etirasetam, (R)-",
      "cid:441341"
     ],
     [
      "4-Etoksianilin",
      "cid:9076"
     ],
     [
      "Fedratinib",
      "cid:16722836"
     ],
     [
      "Fenantridin",
      "cid:9189"
     ],
     [
      "1,7-Fenantrolin",
      "cid:67473"
     ],
     [
      "Fenasilamin",
      "cid:11952"
     ],
     [
      "1-Fenetilamin",
      "cid:7408"
     ],
     [
      "Fenil izosiyanat",
      "cid:7672"
     ],
     [
      "3-Fenil-1H-pirazol",
      "cid:17155"
     ],
     [
      "N-Fenil-2-pirimidinamin",
      "cid:11643997"
     ],
     [
      "N-Fenil-p-fenilenediamin",
      "cid:7564"
     ],
     [
      "Fenilasetonitril",
      "cid:8794"
     ],
     [
      "(Fenilazo)tiyoformik asit 2-fenilhidrazid",
      "cid:657262"
     ],
     [
      "O-Fenilenediamin",
      "cid:7243"
     ],
     [
      "M-Fenilenediamin",
      "cid:7935"
     ],
     [
      "Feniletanolamin",
      "cid:1000"
     ],
     [
      "2-Fenilimidazol",
      "cid:69591"
     ],
     [
      "N-Fenilmaleimit",
      "cid:13662"
     ],
     [
      "Fenilpiperazin",
      "cid:7096"
     ],
     [
      "2-Fenilpiridin",
      "cid:13887"
     ],
     [
      "4-Fenilpiridin",
      "cid:13651"
     ],
     [
      "8-Fenilteofilin",
      "cid:1922"
     ],
     [
      "Feniltiyohidantoin",
      "cid:700731"
     ],
     [
      "Fenilurea",
      "cid:6145"
     ],
     [
      "Fenolindofenol",
      "cid:10379"
     ],
     [
      "Feron",
      "cid:11043"
     ],
     [
      "Fibrins",
      "cid:439199"
     ],
     [
      "Filgotinib",
      "cid:49831257"
     ],
     [
      "Fluoresein 4-izotiyosiyanat",
      "cid:15764346"
     ],
     [
      "Fluoresein 5-izotiyosiyanat",
      "cid:18730"
     ],
     [
      "3-Fluoro-1,2-dihidrokinolin-2-on",
      "cid:11094963"
     ],
     [
      "1-Fluoro-2,3-dinitrobenzen",
      "cid:15556753"
     ],
     [
      "2-Fluoropirimidin",
      "cid:141643"
     ],
     [
      "Flupentiksol",
      "cid:53627486"
     ],
     [
      "Formamidin",
      "cid:68047"
     ],
     [
      "5-Formilsitozin",
      "cid:10986305"
     ],
     [
      "Fruktosamin",
      "cid:20484"
     ],
     [
      "Ftalimidin",
      "cid:10199"
     ],
     [
      "β-D-Glukosamin",
      "cid:441477"
     ],
     [
      "Glutarimit",
      "cid:70726"
     ],
     [
      "Gnf-2",
      "cid:5311510"
     ],
     [
      "1(2H)-İzokinolinon",
      "cid:10284"
     ],
     [
      "4(1H)-Kinazolinon",
      "cid:135408753"
     ],
     [
      "3(2H)-Piridazinon",
      "cid:68153"
     ],
     [
      "2(1H)-Pirimidinon",
      "cid:68401"
     ],
     [
      "Harman",
      "cid:5281404"
     ],
     [
      "Heksahidro-1,4-diazepin",
      "cid:68163"
     ],
     [
      "Heksametilen bisasetamit",
      "cid:3616"
     ],
     [
      "Heksametilen diizosiyanat",
      "cid:13192"
     ],
     [
      "Heksanediamit",
      "cid:12364"
     ],
     [
      "HEPPS",
      "cid:85255"
     ],
     [
      "1-Heptanamin",
      "cid:8127"
     ],
     [
      "Heptazin",
      "cid:15950"
     ],
     [
      "Hidrakrilonitril",
      "cid:8011"
     ],
     [
      "Hidrazinekarboksaldehid",
      "cid:12229"
     ],
     [
      "Hidrazoik asit",
      "cid:24530"
     ],
     [
      "{[2-Hidroksi-1,1-bis(hidroksimetil)etil]amonio}asetat",
      "cid:6992779"
     ],
     [
      "1-(5-Hidroksi-2-okso-2,3-dihidroimidazol-4-il)urea",
      "cid:54079164"
     ],
     [
      "2-Hidroksi-4-morfolinepropanesulfonik asit",
      "cid:109333"
     ],
     [
      "3-Hidroksi-α-((metilamino)metil)benzenemetanol",
      "cid:4782"
     ],
     [
      "1-Hidroksibenzotriazol",
      "cid:75771"
     ],
     [
      "6-Hidroksidopamin",
      "cid:4624"
     ],
     [
      "N-(2-Hidroksietil)akrilamit (stabilized ve MEHQ)",
      "cid:193628"
     ],
     [
      "N-(2-Hidroksietil)etilenediamin",
      "cid:8112"
     ],
     [
      "1-(2-Hidroksietil)piperazin",
      "cid:7677"
     ],
     [
      "8-Hidroksiguanozin",
      "cid:135407175"
     ],
     [
      "5-Hidroksiindol",
      "cid:16054"
     ],
     [
      "4-Hidroksikinolin",
      "cid:69141"
     ],
     [
      "5-(Hidroksimetil)urasil",
      "cid:78168"
     ],
     [
      "4-Hidroksipirimidin",
      "cid:20695"
     ],
     [
      "6-Hidroksipirimidin-2,4(1H,3H)-dion",
      "cid:513624"
     ],
     [
      "N-(2-Hidroksipropil)metakrilamit",
      "cid:38622"
     ],
     [
      "N-Hidroksisuksinimit",
      "cid:80170"
     ],
     [
      "N-Hidroksisülfosuksinimit",
      "cid:133909"
     ],
     [
      "Hidroksitriptamin",
      "cid:13571630"
     ],
     [
      "L-Histidinol",
      "cid:165271"
     ],
     [
      "İmidazo(1,2-a)piridin",
      "cid:78960"
     ],
     [
      "İmidazo(4,5-b)piridin",
      "cid:67504"
     ],
     [
      "2H-İmidazol-2-on",
      "cid:11819039"
     ],
     [
      "İmidazolidin",
      "cid:449488"
     ],
     [
      "2-İmidazolidinon",
      "cid:8453"
     ],
     [
      "2-İmidazolin",
      "cid:68156"
     ],
     [
      "İmidazolon",
      "cid:504"
     ],
     [
      "2-İminotiyolan",
      "cid:433941"
     ],
     [
      "İndoksakarb, (+-)-",
      "cid:9936739"
     ],
     [
      "1H-İndol-2-ol",
      "cid:65531"
     ],
     [
      "1H-İndol-3-amin",
      "cid:230280"
     ],
     [
      "İndol-3-asetamit",
      "cid:397"
     ],
     [
      "İndol-3-asetonitril",
      "cid:351795"
     ],
     [
      "İndol-3-karboksaldehid",
      "cid:10256"
     ],
     [
      "1H-İndolamin",
      "cid:122074"
     ],
     [
      "İnfigratinib",
      "cid:53235510"
     ],
     [
      "İpsapiron",
      "cid:56971"
     ],
     [
      "4-İyodo-α-metil-N-(1-metiletil)benzeneetanamin",
      "cid:3729"
     ],
     [
      "İyodoasetamit",
      "cid:3727"
     ],
     [
      "İzoamil nitrit",
      "cid:8053"
     ],
     [
      "İzoforon diizosiyanat",
      "cid:169132"
     ],
     [
      "İzoguanin",
      "cid:76900"
     ],
     [
      "İzoindolin",
      "cid:422478"
     ],
     [
      "İzoksazolin",
      "cid:12304501"
     ],
     [
      "İzoksikam",
      "cid:54677972"
     ]
    ]
   },
   {
    "title": "Azotlu metabolitler (İ–O)",
    "items": [
     [
      "İzoluminol",
      "cid:95014"
     ],
     [
      "İzonikotinamit",
      "cid:15074"
     ],
     [
      "İzopenteniladenin",
      "cid:92180"
     ],
     [
      "N-İzopropilakrilamit",
      "cid:16637"
     ],
     [
      "İzosiyanik asit",
      "cid:6347"
     ],
     [
      "İzotiyosiyanik asit",
      "cid:62481"
     ],
     [
      "Kalmodulin",
      "cid:25244460"
     ],
     [
      "Kapsazepin",
      "cid:2733484"
     ],
     [
      "Karbamoditiyoik asit",
      "cid:3001860"
     ],
     [
      "Karbamotiyoik asit, dipropil-, S-propil ester",
      "cid:16003"
     ],
     [
      "Karbohidrazid",
      "cid:73948"
     ],
     [
      "Karboksiamidotriazol",
      "cid:108144"
     ],
     [
      "Karbonil siyanür (m-klorofenil)hidrazon",
      "cid:2603"
     ],
     [
      "Karbonil siyanür p-trifluorometoksifenilhidrazon",
      "cid:3330"
     ],
     [
      "1,1'-Karbonildiimidazol",
      "cid:68263"
     ],
     [
      "Kariporid",
      "cid:151172"
     ],
     [
      "Katekolamin",
      "cid:189460"
     ],
     [
      "Kizartinib",
      "cid:24889392"
     ],
     [
      "Klinafloksasin",
      "cid:60063"
     ],
     [
      "Klorfentermin",
      "cid:10007"
     ],
     [
      "1-Kloro-2-nitrobenzen",
      "cid:6945"
     ],
     [
      "P-kloroamfetamin",
      "cid:3127"
     ],
     [
      "4-Kloroanilin",
      "cid:7812"
     ],
     [
      "2-Kloroanilin",
      "cid:7240"
     ],
     [
      "3-Kloroanilin",
      "cid:7932"
     ],
     [
      "N-kloroanilin",
      "cid:258030"
     ],
     [
      "Kloroasetamit",
      "cid:6580"
     ],
     [
      "Kloroasetanilid",
      "cid:11485"
     ],
     [
      "Klorosuksinimit",
      "cid:31398"
     ],
     [
      "5-Klorurasil",
      "cid:15758"
     ],
     [
      "Klozapin N-oksit",
      "cid:135445691"
     ],
     [
      "Kobimetinib (rasemat)",
      "cid:51038893"
     ],
     [
      "Ksav-939",
      "cid:135418940"
     ],
     [
      "Ksilenol orang",
      "cid:73041"
     ],
     [
      "Kumarin 6",
      "cid:100334"
     ],
     [
      "1H-1Lambda~4~,2-tiyazol-1-on",
      "cid:15739356"
     ],
     [
      "Levokabastin",
      "cid:54385"
     ],
     [
      "Liarozol",
      "cid:60652"
     ],
     [
      "Lipoamit",
      "cid:863"
     ],
     [
      "Lumakaftor",
      "cid:16678941"
     ],
     [
      "M-3M3FBS",
      "cid:761523"
     ],
     [
      "Malonamit",
      "cid:7911"
     ],
     [
      "Mandelonitril",
      "cid:10758"
     ],
     [
      "Marbofloksasin",
      "cid:60651"
     ],
     [
      "2-Merkaptobenzimidazol",
      "cid:707035"
     ],
     [
      "Metakrilamit",
      "cid:6595"
     ],
     [
      "Metakrilonitril",
      "cid:31368"
     ],
     [
      "Metamfetamin",
      "cid:1206"
     ],
     [
      "Metanefrin",
      "cid:21100"
     ],
     [
      "Metanetiyoamit",
      "cid:3005587"
     ],
     [
      "Metanolamin",
      "cid:6420096"
     ],
     [
      "Metil nitrat",
      "cid:11724"
     ],
     [
      "2-Metil-1-(4-(metiltiyo)fenil)-2-morfolino-1-propanon",
      "cid:92387"
     ],
     [
      "1-Metil-2-nitro-1-nitrosoguanidin",
      "cid:9562060"
     ],
     [
      "N-Metil-N-nitrosurea",
      "cid:12699"
     ],
     [
      "N-Metil-N'-nitro-N-nitrosoguanidin",
      "cid:135436526"
     ],
     [
      "N-metil-p-aminofenol",
      "cid:5931"
     ],
     [
      "1-Metiladenozin",
      "cid:27476"
     ],
     [
      "2-(4'-(Metilamino)fenil)-6-hidroksibenzotiyazol",
      "cid:10171487"
     ],
     [
      "N-Metilanilin",
      "cid:7515"
     ],
     [
      "N-Metilasetamit",
      "cid:6582"
     ],
     [
      "N-Metilbenzilamin",
      "cid:7669"
     ],
     [
      "2-Metilbenzimidazol",
      "cid:11984"
     ],
     [
      "Metilenebisakrilamit",
      "cid:8041"
     ],
     [
      "N-Metilformamit",
      "cid:31254"
     ],
     [
      "Metilguanidin",
      "cid:10111"
     ],
     [
      "7-Metilguanin",
      "cid:135398679"
     ],
     [
      "O-(6)-Metilguanin",
      "cid:65275"
     ],
     [
      "1-Metilguanin",
      "cid:70315"
     ],
     [
      "Metilhidrazin",
      "cid:6061"
     ],
     [
      "2-Metilimidazol",
      "cid:12749"
     ],
     [
      "1-Metilimidazol",
      "cid:1390"
     ],
     [
      "1-Metilindol",
      "cid:11781"
     ],
     [
      "1-Metilinozin",
      "cid:65095"
     ],
     [
      "8-Metilkinolin",
      "cid:11910"
     ],
     [
      "1-Metilksantin",
      "cid:80220"
     ],
     [
      "4-(metilnitrosamino)-1-(3-piridil)-1-Bütanon",
      "cid:47289"
     ],
     [
      "N-Metilolakrilamit",
      "cid:13543"
     ],
     [
      "1-Metilpiperazin",
      "cid:53167"
     ],
     [
      "N-Metilpiperidin",
      "cid:12291"
     ],
     [
      "1-Metilpirol",
      "cid:7304"
     ],
     [
      "5-Metilsitidin",
      "cid:92918"
     ],
     [
      "3-Metilsitozin",
      "cid:140523"
     ],
     [
      "Metilurea",
      "cid:11719"
     ],
     [
      "2-Metoksianilin",
      "cid:7000"
     ],
     [
      "2-Metoksietilamin",
      "cid:8018"
     ],
     [
      "3-Metoksipiridin",
      "cid:23719"
     ],
     [
      "3-Metoksipropilamin",
      "cid:1672"
     ],
     [
      "3-Metoksitiramin",
      "cid:1669"
     ],
     [
      "5-Metoksitriptamin",
      "cid:1833"
     ],
     [
      "Miksin",
      "cid:135452479"
     ],
     [
      "MK 886",
      "cid:3651377"
     ],
     [
      "Monodansilkadaverin",
      "cid:4247"
     ],
     [
      "Monokloramin",
      "cid:25423"
     ],
     [
      "Morfin 6-glukuronid",
      "cid:5360621"
     ],
     [
      "2-(N-morfolino)-Etanesülfonik asit",
      "cid:4478249"
     ],
     [
      "2-Morfolinoetanol",
      "cid:61163"
     ],
     [
      "MPTP",
      "cid:1388"
     ],
     [
      "N,N,N',N'-Tetrametil-p-fenilenediamin",
      "cid:7490"
     ],
     [
      "N,N,N',N'-Tetrametilazodikarboksamit",
      "cid:4278"
     ],
     [
      "N,N,N',N'-Tetrametiletilenediamin",
      "cid:8037"
     ],
     [
      "N,N'-Dimetilurea",
      "cid:7293"
     ],
     [
      "N,N'-Disikloheksilurea",
      "cid:4277"
     ],
     [
      "N(α)-Metilhistamin",
      "cid:912"
     ],
     [
      "N5-Formil-THF",
      "cid:135402009"
     ],
     [
      "N6-Metiladenin",
      "cid:67955"
     ],
     [
      "1,5-Naftalen diizosiyanat",
      "cid:18503"
     ],
     [
      "Naftalimit",
      "cid:66491"
     ],
     [
      "1-Naftil izotiyosiyanat",
      "cid:11080"
     ],
     [
      "N-(1-Naftil)etilenediamin",
      "cid:15107"
     ],
     [
      "1-Naftilamin",
      "cid:8640"
     ],
     [
      "2-Naftilamin",
      "cid:7057"
     ],
     [
      "1,8-Naftiridin",
      "cid:136069"
     ],
     [
      "1,5-Naftiridin",
      "cid:136070"
     ],
     [
      "NBD-Kl",
      "cid:25043"
     ],
     [
      "Nekrostatin-1",
      "cid:2828334"
     ],
     [
      "4-Nitro-1,2-fenilenediamin",
      "cid:5111791"
     ],
     [
      "4-Nitroanilin",
      "cid:7475"
     ],
     [
      "N-Nitroanilin",
      "cid:61191"
     ],
     [
      "3-Nitroanilin",
      "cid:7423"
     ],
     [
      "4-Nitroanizol",
      "cid:7485"
     ],
     [
      "3-Nitrobenzaldehid",
      "cid:7449"
     ],
     [
      "4-Nitrobenzaldehit",
      "cid:541"
     ],
     [
      "4-Nitrobenzoil klorür",
      "cid:8502"
     ],
     [
      "2-Nitrofenol",
      "cid:6947"
     ],
     [
      "3-Nitrofenol",
      "cid:11137"
     ],
     [
      "2-Nitrofuran",
      "cid:11865"
     ],
     [
      "Nitrogen trioksid",
      "cid:61526"
     ],
     [
      "2-Nitroimidazol",
      "cid:10701"
     ],
     [
      "4-Nitroimidazol",
      "cid:18208"
     ],
     [
      "4-Nitrokinolin 1-oksit",
      "cid:5955"
     ],
     [
      "Nitron",
      "cid:6350"
     ],
     [
      "1-Nitronaftalen",
      "cid:6849"
     ],
     [
      "1-Nitropropan",
      "cid:7903"
     ],
     [
      "Nitrosobenzen",
      "cid:11473"
     ],
     [
      "N-Nitrosodimetilamin",
      "cid:6124"
     ],
     [
      "Nitrosoguanidin",
      "cid:12660"
     ],
     [
      "Nitrosometan",
      "cid:70075"
     ],
     [
      "N-Nitrosomorfolin",
      "cid:6046"
     ],
     [
      "N-Nitrosopirolidin",
      "cid:13591"
     ],
     [
      "Nitrosurea",
      "cid:105035"
     ],
     [
      "2-Nitrotoluen",
      "cid:6944"
     ],
     [
      "4-Nitrotoluen",
      "cid:7473"
     ],
     [
      "3-Nitrotoluen",
      "cid:7422"
     ],
     [
      "Nonilamin",
      "cid:16215"
     ],
     [
      "(+-)-Normetanefrin",
      "cid:1237"
     ],
     [
      "1,3,4-Oksadiazol",
      "cid:97428"
     ],
     [
      "1,2,5-Oksadiazol",
      "cid:67517"
     ],
     [
      "1,2,4-Oksadiazol",
      "cid:6451463"
     ],
     [
      "Oksazolin",
      "cid:68157"
     ],
     [
      "8-Oksoguanin",
      "cid:135420630"
     ],
     [
      "2-Oksopropanedinitril",
      "cid:517957"
     ]
    ]
   },
   {
    "title": "Azotlu metabolitler (O–Z)",
    "items": [
     [
      "(2-Oksopropil)amin",
      "cid:215"
     ],
     [
      "Oksotremorin",
      "cid:4630"
     ],
     [
      "Oktilamin",
      "cid:8143"
     ],
     [
      "Oltipraz",
      "cid:47318"
     ],
     [
      "Pantetein",
      "cid:439322"
     ],
     [
      "Paraksantin",
      "cid:4687"
     ],
     [
      "Pentanamit",
      "cid:12298"
     ],
     [
      "Perfluorotributilamin",
      "cid:9397"
     ],
     [
      "Peroksinitrus asit",
      "cid:123349"
     ],
     [
      "Pikonol",
      "cid:11474"
     ],
     [
      "Pikril klorür",
      "cid:6953"
     ],
     [
      "Piktilisib",
      "cid:17755052"
     ],
     [
      "Pimonidazol",
      "cid:50981"
     ],
     [
      "Piosiyanin",
      "cid:6817"
     ],
     [
      "2,3-Piperazinedion",
      "cid:72761"
     ],
     [
      "2,5-Piperazinedion",
      "cid:7817"
     ],
     [
      "2-Piperidon",
      "cid:12665"
     ],
     [
      "Pipes",
      "cid:79723"
     ],
     [
      "1H-Pirazol-3-ol",
      "cid:351317"
     ],
     [
      "1H-Pirazol-5-ol, 3-metil-1-fenil-",
      "cid:70335"
     ],
     [
      "Pirazolidin",
      "cid:79033"
     ],
     [
      "1H-Pirazolo(4,3-d)pirimidin",
      "cid:21083976"
     ],
     [
      "Pirazolon",
      "cid:11513733"
     ],
     [
      "Piridin N-oksit",
      "cid:12753"
     ],
     [
      "3-Piridinamin, 6-((4-aminofenil)sülfonil)-",
      "cid:79398"
     ],
     [
      "2-Piridinekarboksaldehid",
      "cid:14273"
     ],
     [
      "4-Piridinekarboksaldehid",
      "cid:13389"
     ],
     [
      "2-Piridinekarboksamit",
      "cid:15070"
     ],
     [
      "Piridinolin",
      "cid:105068"
     ],
     [
      "Pirido(3,2-d)pirimidin",
      "cid:17882607"
     ],
     [
      "Piritiyon",
      "cid:1570"
     ],
     [
      "3-(Pirolidin-2-il)piridin",
      "cid:412"
     ],
     [
      "Pirolidin-2-karbaldehid",
      "cid:3323161"
     ],
     [
      "Pirolidines",
      "cid:10176084"
     ],
     [
      "Pirolin",
      "cid:94395"
     ],
     [
      "1,3-Propanediamin",
      "cid:428"
     ],
     [
      "1,1-Propanediamin",
      "cid:14954072"
     ],
     [
      "Propargilamin",
      "cid:239041"
     ],
     [
      "Propilenediamin",
      "cid:6567"
     ],
     [
      "5-Propinilurasil",
      "cid:131813"
     ],
     [
      "Psilosin",
      "cid:4980"
     ],
     [
      "Pterin",
      "cid:135398660"
     ],
     [
      "Pterin H B2",
      "cid:135398729"
     ],
     [
      "Razoksan",
      "cid:30623"
     ],
     [
      "RDX",
      "cid:8490"
     ],
     [
      "Resorufin",
      "cid:69462"
     ],
     [
      "Ro 5-4864",
      "cid:1688"
     ],
     [
      "Rodanin",
      "cid:1201546"
     ],
     [
      "(1S,2R)-2-Amino-1-fenilpropan-1-ol",
      "cid:26934"
     ],
     [
      "5'-S-[(3S)-3-azanyumil-3-karboksilatopropil]-5'-tiyoadenozin",
      "cid:25246222"
     ],
     [
      "SB 216763",
      "cid:176158"
     ],
     [
      "Sb-202190",
      "cid:5169"
     ],
     [
      "Sb-203580",
      "cid:176155"
     ],
     [
      "Sefprozil",
      "cid:62977"
     ],
     [
      "Semikarbazit",
      "cid:5196"
     ],
     [
      "Serinol",
      "cid:68294"
     ],
     [
      "Si-1040",
      "cid:6918454"
     ],
     [
      "α-Sihalotrin",
      "cid:443046"
     ],
     [
      "Sikloguanil",
      "cid:9049"
     ],
     [
      "Sikloheksan-1,1-diamin",
      "cid:17842493"
     ],
     [
      "Sikloheksanekarboksamit",
      "cid:14283"
     ],
     [
      "Sikloheksanon oksim",
      "cid:7517"
     ],
     [
      "Sikloheksilamin",
      "cid:7965"
     ],
     [
      "3-(sikloheksilamino)-1-Propanesülfonik asit",
      "cid:70815"
     ],
     [
      "Siklopentilamin",
      "cid:2906"
     ],
     [
      "Sistamin",
      "cid:2915"
     ],
     [
      "Sivelestat",
      "cid:107706"
     ],
     [
      "Siyanik asit",
      "cid:540"
     ],
     [
      "6-Siyano-7-nitrokinoksalin-2,3-dion",
      "cid:3721046"
     ],
     [
      "Siyanoasetamit",
      "cid:7898"
     ],
     [
      "Siyanogen",
      "cid:9999"
     ],
     [
      "Siyanogen klorür",
      "cid:10477"
     ],
     [
      "Siyanurik klorür",
      "cid:7954"
     ],
     [
      "Siyanür",
      "cid:5975"
     ],
     [
      "3,3'-Sulfonildianilin",
      "cid:11741"
     ],
     [
      "Suriklon",
      "cid:40903"
     ],
     [
      "Süksinamit",
      "cid:8036"
     ],
     [
      "Süksinonitril",
      "cid:8062"
     ],
     [
      "Sülfakinoksalin",
      "cid:5338"
     ],
     [
      "Sülfamit",
      "cid:82267"
     ],
     [
      "Sülforafan",
      "cid:5350"
     ],
     [
      "Taurodeoksikolik asit",
      "cid:2733768"
     ],
     [
      "L-Tenuazonik asit",
      "cid:54678599"
     ],
     [
      "1,4,7,10-Tetraazasiklododekan",
      "cid:64963"
     ],
     [
      "1,4,8,11-Tetraazasiklotetradekan",
      "cid:64964"
     ],
     [
      "Tetrahidro-β-karbolin",
      "cid:107838"
     ],
     [
      "1,2,3,4-Tetrahidroizokinolin",
      "cid:7046"
     ],
     [
      "1,2,3,4-Tetrahidrokinolin",
      "cid:69460"
     ],
     [
      "2,3,4,5-Tetrahidropiridin",
      "cid:68161"
     ],
     [
      "Tetrahidropirimidin",
      "cid:5231957"
     ],
     [
      "Tetrametilheksametilenediamin",
      "cid:8097"
     ],
     [
      "2,2,6,6-Tetrametilpiperidin",
      "cid:13035"
     ],
     [
      "2,2,6,6-Tetrametilpiperidin-1-ol",
      "cid:549976"
     ],
     [
      "Tetrametilurea",
      "cid:12437"
     ],
     [
      "Tetranitrometan",
      "cid:10509"
     ],
     [
      "Tetrasiyanokinodimetan",
      "cid:73697"
     ],
     [
      "1,2,3,4-Tetrazin",
      "cid:12443366"
     ],
     [
      "Tetretilenepentamin",
      "cid:8197"
     ],
     [
      "Tgba01AD",
      "cid:1177"
     ],
     [
      "Tiazolin",
      "cid:120269"
     ],
     [
      "1,2,3-Tiyadiazol",
      "cid:67518"
     ],
     [
      "1,3,4-Tiyadiazol",
      "cid:119391"
     ],
     [
      "Tiyamiprin",
      "cid:3379405"
     ],
     [
      "1,2-Tiyazin",
      "cid:15789245"
     ],
     [
      "Tiyazolidin",
      "cid:10444"
     ],
     [
      "2-Tiyazolidinon",
      "cid:97431"
     ],
     [
      "Tiyenopiridin",
      "cid:12210218"
     ],
     [
      "Tiyoasetamit",
      "cid:2723949"
     ],
     [
      "Tiyobarbiturik asit",
      "cid:2723628"
     ],
     [
      "2-Tiyohidantoin",
      "cid:1274030"
     ],
     [
      "6-Tiyoinozin",
      "cid:676166"
     ],
     [
      "Tiyokarbamik asit",
      "cid:167559"
     ],
     [
      "Tiyomorfolin",
      "cid:67164"
     ],
     [
      "Tiyomorfolin 1,1-dioksit",
      "cid:6484228"
     ],
     [
      "Tiyonitrus asit",
      "cid:11389353"
     ],
     [
      "Tiyoperamit",
      "cid:3035905"
     ],
     [
      "Tiyosemikarbazid",
      "cid:2723789"
     ],
     [
      "Tiyosiyanat",
      "cid:9322"
     ],
     [
      "Tiyurasil",
      "cid:1269845"
     ],
     [
      "Toluen 2,6-diizosiyanat",
      "cid:7040"
     ],
     [
      "O-Toluidin",
      "cid:7242"
     ],
     [
      "M-toluidin",
      "cid:7934"
     ],
     [
      "Tosilkloramit",
      "cid:31388"
     ],
     [
      "Tramiprosat",
      "cid:1646"
     ],
     [
      "Tri-hidroksimetilaminometan",
      "cid:9877341"
     ],
     [
      "1,4,7-Triazasiklononan",
      "cid:188318"
     ],
     [
      "Triazen",
      "cid:115034"
     ],
     [
      "1,3,5-Triazin-2,4-diamin",
      "cid:10435"
     ],
     [
      "1,2,4-Triazin-3,5(2H,4H)-dion",
      "cid:68037"
     ],
     [
      "Tributilamin",
      "cid:7622"
     ],
     [
      "Trifluoroasetamit",
      "cid:67717"
     ],
     [
      "Triglisidil izosiyanurat",
      "cid:17142"
     ],
     [
      "Trimetafan",
      "cid:23576"
     ],
     [
      "1,3,5-Trinitrobenzen",
      "cid:7434"
     ],
     [
      "2,3,4-Trinitrobenzen-1-sülfonik asit",
      "cid:19777023"
     ],
     [
      "Trinitrobenzenesülfonik asit",
      "cid:11045"
     ],
     [
      "2,3,4-Trinitrotoluen",
      "cid:11763"
     ],
     [
      "Triparanol",
      "cid:6536"
     ],
     [
      "Tris(2-aminoetil)amin",
      "cid:77731"
     ],
     [
      "N-(Tris(hidroksimetil)metil)-3-aminopropanesülfonik asit",
      "cid:121591"
     ],
     [
      "Umbralisib",
      "cid:72950888"
     ],
     [
      "Urea, N,N''-sülfonilbis-",
      "cid:104818"
     ],
     [
      "Valeronitril",
      "cid:8061"
     ],
     [
      "Vanokserin",
      "cid:3455"
     ],
     [
      "N-Vinilasetamit",
      "cid:78875"
     ],
     [
      "1-Vinilimidazol",
      "cid:66171"
     ],
     [
      "2-Vinilpiridin",
      "cid:7521"
     ],
     [
      "4-Vinilpiridin",
      "cid:7502"
     ],
     [
      "N-Vinilpirolidin",
      "cid:3014294"
     ],
     [
      "Zaprinast",
      "cid:135399235"
     ],
     [
      "Zoksazolamin",
      "cid:6103"
     ]
    ]
   },
   {
    "title": "Diğer metabolitler (A–F)",
    "items": [
     [
      "Akriloil klorür",
      "cid:13140"
     ],
     [
      "Alil benzoat",
      "cid:11406"
     ],
     [
      "Alil format",
      "cid:61278"
     ],
     [
      "Alil glisidil eter",
      "cid:7838"
     ],
     [
      "Alil klorür",
      "cid:7850"
     ],
     [
      "trans-Aloosimen",
      "cid:5368821"
     ],
     [
      "Amentoflavon",
      "cid:5281600"
     ],
     [
      "tert-Amil metil eter",
      "cid:61247"
     ],
     [
      "Anetol",
      "cid:7703"
     ],
     [
      "Apigenin 7-O-glukozit",
      "cid:5280704"
     ],
     [
      "Asaron",
      "cid:636822"
     ],
     [
      "Asenaftilen",
      "cid:9161"
     ],
     [
      "Asetoasetaldehid",
      "cid:4686860"
     ],
     [
      "Aurintrikarboksilik asit",
      "cid:2259"
     ],
     [
      "1,4-Benzodioksan",
      "cid:10301"
     ],
     [
      "1,3-Benzodioksol",
      "cid:9229"
     ],
     [
      "Benzoil klorür",
      "cid:7412"
     ],
     [
      "1,2-Benzokinon",
      "cid:11421"
     ],
     [
      "Benzopiran",
      "cid:9211"
     ],
     [
      "4H-1-Benzopiran",
      "cid:136068"
     ],
     [
      "(1,1'-bifenil)-2,3'-Diol",
      "cid:33665"
     ],
     [
      "Bifenilen",
      "cid:9214"
     ],
     [
      "2,2'-Bifuran",
      "cid:80006"
     ],
     [
      "Bikarbonat",
      "cid:769"
     ],
     [
      "Bis(4-hidroksifenil)metan",
      "cid:12111"
     ],
     [
      "1,1-Bis(4-klorofenil)etanol",
      "cid:6624"
     ],
     [
      "Bisfenol AF",
      "cid:73864"
     ],
     [
      "Bisikloheksil",
      "cid:7094"
     ],
     [
      "Bornan-2,3-dion",
      "cid:25208"
     ],
     [
      "Bromodiklorometan",
      "cid:6359"
     ],
     [
      "4-Bromofenol",
      "cid:7808"
     ],
     [
      "But-2-en",
      "cid:12220"
     ],
     [
      "But-2-enal",
      "cid:20138"
     ],
     [
      "3-Buten-1-ol",
      "cid:69389"
     ],
     [
      "1,2-Bütadien",
      "cid:11535"
     ],
     [
      "1,3-Bütadiin",
      "cid:9997"
     ],
     [
      "Bütanedial",
      "cid:12524"
     ],
     [
      "Bütanediol diakrilat",
      "cid:70613"
     ],
     [
      "1,4-Bütanediol diglisidil eter",
      "cid:17046"
     ],
     [
      "Bütil akrilat",
      "cid:8846"
     ],
     [
      "tert-Bütil asetat",
      "cid:10908"
     ],
     [
      "tert-Bütil hidroperoksid",
      "cid:6410"
     ],
     [
      "Bütil iyodür",
      "cid:10962"
     ],
     [
      "Bütil metakrilat",
      "cid:7354"
     ],
     [
      "Bütil metil eter",
      "cid:12338"
     ],
     [
      "Bütil vinil eter",
      "cid:8108"
     ],
     [
      "Bütilbenzen",
      "cid:7705"
     ],
     [
      "tert-Bütilbenzen",
      "cid:7366"
     ],
     [
      "1,3-Bütileneglikol dimetakrilat",
      "cid:70916"
     ],
     [
      "4-Bütilfenol",
      "cid:15420"
     ],
     [
      "N-bütilhidroperoksid",
      "cid:123219"
     ],
     [
      "2-Bütin-1,4-diol",
      "cid:8066"
     ],
     [
      "Bütirik anhidrit",
      "cid:7798"
     ],
     [
      "β-CITRONELLOL, (R)-",
      "cid:101977"
     ],
     [
      "Citral",
      "cid:8843"
     ],
     [
      "Di-tert-bütil eter",
      "cid:22541"
     ],
     [
      "Dialil eter",
      "cid:11194"
     ],
     [
      "Diasetildiklorofluoresein",
      "cid:104913"
     ],
     [
      "Dibromoklorometan",
      "cid:31296"
     ],
     [
      "Diepoksibutan",
      "cid:11254"
     ],
     [
      "1,2-Dietenilbenzen",
      "cid:66666"
     ],
     [
      "Dietil ftalat",
      "cid:6781"
     ],
     [
      "1,2-Dietilbenzen",
      "cid:8657"
     ],
     [
      "Dietilen glikol dimetakrilat",
      "cid:16891"
     ],
     [
      "Dietilen glikol monobutil eter",
      "cid:8177"
     ],
     [
      "1,1-Difluoroetan",
      "cid:6368"
     ],
     [
      "1,2-Difluoroetan",
      "cid:12223"
     ],
     [
      "Difluorometan",
      "cid:6345"
     ],
     [
      "Diglisidil eter",
      "cid:16704"
     ],
     [
      "Diheksil eter",
      "cid:8198"
     ],
     [
      "Dihidrobenzofuran",
      "cid:10329"
     ],
     [
      "2,4-Dihidroksibenzofenon",
      "cid:8572"
     ],
     [
      "1,2-Dihidronaftalen",
      "cid:9938"
     ],
     [
      "4',5'-Dihidropsoralen",
      "cid:151467"
     ],
     [
      "Diiyodometan",
      "cid:6346"
     ],
     [
      "Diketen",
      "cid:12661"
     ],
     [
      "2,2-Dikloro-1,1,1-trifloroetan",
      "cid:9385"
     ],
     [
      "1,3-Dikloro-2,2-bis(klorometil)propan",
      "cid:76700"
     ],
     [
      "1,3-Dikloroaseton",
      "cid:10793"
     ],
     [
      "1,3-Diklorobenzen",
      "cid:10943"
     ],
     [
      "2',7'-Diklorodihidrofluoresein diasetat",
      "cid:77718"
     ],
     [
      "2,2-Dikloroetanol",
      "cid:11718"
     ],
     [
      "1,1-Dikloroetilen",
      "cid:6366"
     ],
     [
      "1,2-Dikloroetilen",
      "cid:10900"
     ],
     [
      "2,4-Diklorofenol",
      "cid:8449"
     ],
     [
      "2,3-Diklorofenol",
      "cid:11334"
     ],
     [
      "2',7'-Diklorofluoresein",
      "cid:64944"
     ],
     [
      "Dimedon",
      "cid:31358"
     ],
     [
      "1,1-Dimetil-2-(2-metil-1-propenil)siklopropan",
      "cid:520632"
     ],
     [
      "3,7-Dimetil-2,6-oktadienol",
      "cid:4458"
     ],
     [
      "7,7-Dimetil-3-metilen-bisiklo[4.1.0]heptan",
      "cid:11129"
     ],
     [
      "2,4-Dimetil-3-pentanon",
      "cid:11271"
     ],
     [
      "3,7-Dimetil-7-okten-1-ol",
      "cid:543323"
     ],
     [
      "2,2-Dimetilbutan",
      "cid:6403"
     ],
     [
      "2,5-Dimetilheksan",
      "cid:11592"
     ],
     [
      "1,2-Dimetilnaftalen",
      "cid:11317"
     ],
     [
      "3,7-Dimetilokta-2,6-dienil asetat",
      "cid:7780"
     ],
     [
      "2,4-Dimetilpentan",
      "cid:7907"
     ],
     [
      "2',4'-Dimetilpropiofenon",
      "cid:583762"
     ],
     [
      "2,2-Dimetoksipropan",
      "cid:6495"
     ],
     [
      "1,3-Dioksan",
      "cid:10450"
     ],
     [
      "1,2-Dioksetan",
      "cid:122029"
     ],
     [
      "1,4-Dioksin",
      "cid:78968"
     ],
     [
      "1,3-Dioksol",
      "cid:11029757"
     ],
     [
      "1,3-Dioksolan",
      "cid:12586"
     ],
     [
      "1,2-Dioksolan",
      "cid:138198"
     ],
     [
      "P-divinilbenzen",
      "cid:66041"
     ],
     [
      "Dodekanedioik asit",
      "cid:12736"
     ],
     [
      "1-Dodesen",
      "cid:8183"
     ],
     [
      "(E)-1,3-Dikloropropen",
      "cid:24726"
     ],
     [
      "1-Etenil-4-metilbenzen",
      "cid:12161"
     ],
     [
      "Etil 2-(6-(4-klorofenoksi)heksil)-2-oksiranekarboksilat",
      "cid:123823"
     ],
     [
      "Etil kloroformat",
      "cid:10928"
     ],
     [
      "Etil Metil Eter",
      "cid:10903"
     ],
     [
      "Etil tert-bütil eter",
      "cid:12512"
     ],
     [
      "1-Etil-2-metilbenzen",
      "cid:11903"
     ],
     [
      "2-Etilakrilik asit",
      "cid:19166"
     ],
     [
      "Etilen glikol dimetakrilat",
      "cid:7355"
     ],
     [
      "Etilen glikol monometil eter asetat",
      "cid:8054"
     ],
     [
      "2-Etilheksil akrilat",
      "cid:7636"
     ],
     [
      "Etinol",
      "cid:123441"
     ],
     [
      "7-Etoksikumarin",
      "cid:35703"
     ],
     [
      "5-Fam",
      "cid:123755"
     ],
     [
      "β-Felandren",
      "cid:11142"
     ],
     [
      "Fenetol",
      "cid:7674"
     ],
     [
      "Fenil-1,4-benzokinon",
      "cid:9688"
     ],
     [
      "2-Fenilbutirik asit",
      "cid:7012"
     ],
     [
      "Fenilglioksal",
      "cid:14090"
     ],
     [
      "3-Fenilprop-2-enal",
      "cid:307"
     ],
     [
      "3-Fenilpropionat",
      "cid:4740700"
     ],
     [
      "Fenipentol",
      "cid:3338"
     ],
     [
      "α-Fenken",
      "cid:28930"
     ],
     [
      "Fenoksimetanol",
      "cid:18373617"
     ],
     [
      "Floroform",
      "cid:6373"
     ],
     [
      "9-Fluorenilmetil kloroformat",
      "cid:34367"
     ],
     [
      "Fluoresein, diasetat",
      "cid:65047"
     ],
     [
      "Fluoroetan",
      "cid:9620"
     ],
     [
      "Fluorometan",
      "cid:11638"
     ],
     [
      "Format",
      "cid:283"
     ]
    ]
   },
   {
    "title": "Diğer metabolitler (F–M)",
    "items": [
     [
      "Formik anhidrit",
      "cid:9548680"
     ],
     [
      "Formil klorür",
      "cid:75720"
     ],
     [
      "4-Formilbenzoik asit",
      "cid:12088"
     ],
     [
      "Galokatekin",
      "cid:65084"
     ],
     [
      "Glikol monoheksil eter",
      "cid:8170"
     ],
     [
      "Glikolaldehid",
      "cid:756"
     ],
     [
      "Glisidil metakrilat",
      "cid:7837"
     ],
     [
      "Glisidol",
      "cid:11164"
     ],
     [
      "Glutarik anhidrit",
      "cid:7940"
     ],
     [
      "Gris-peg",
      "cid:3512"
     ],
     [
      "2(3H)-Furanon",
      "cid:140765"
     ],
     [
      "2,4-Heksadienoik asit",
      "cid:5251"
     ],
     [
      "Heksafluoroaseton",
      "cid:12695"
     ],
     [
      "1,1,1,3,3,3-Heksafluoropropan",
      "cid:12722"
     ],
     [
      "Heksahidroftalik anhidrit",
      "cid:85689"
     ],
     [
      "3A,4,5,6,7,7a-heksahidroinden-1,2,3-trion",
      "cid:51381126"
     ],
     [
      "Heksametildisiloksan",
      "cid:24764"
     ],
     [
      "Heksanediol",
      "cid:147023"
     ],
     [
      "2,5-Heksanedion",
      "cid:8035"
     ],
     [
      "2-Heksanol",
      "cid:12297"
     ],
     [
      "2-Heksanon",
      "cid:11583"
     ],
     [
      "Heksenal",
      "cid:10460"
     ],
     [
      "Heksil akrilat",
      "cid:17259"
     ],
     [
      "Heksilbenzen",
      "cid:14109"
     ],
     [
      "1,5-hekzadien",
      "cid:11598"
     ],
     [
      "Hekzaflorobenzen",
      "cid:9805"
     ],
     [
      "Hekzafloroizopropanol",
      "cid:13529"
     ],
     [
      "Hekzafloropropilen",
      "cid:8302"
     ],
     [
      "Hekzakloroetan",
      "cid:6214"
     ],
     [
      "1,1,1,2,3,3,3-Heptafluoropropan",
      "cid:67940"
     ],
     [
      "Heptanoat",
      "cid:93052"
     ],
     [
      "2-Hepten, (2E)-",
      "cid:639662"
     ],
     [
      "2-Hidroksi-1-naftaldehid",
      "cid:12819"
     ],
     [
      "1-Hidroksi-2-naftoik asit",
      "cid:6844"
     ],
     [
      "3-(3-Hidroksi-4-metoksifenil)prop-2-enoik asit",
      "cid:92126"
     ],
     [
      "α-Hidroksiasetofenon",
      "cid:68490"
     ],
     [
      "P-hidroksibenzoat",
      "cid:54675830"
     ],
     [
      "5-Hidroksidekanoik asit",
      "cid:1825"
     ],
     [
      "2-Hidroksietil metakrilat",
      "cid:13360"
     ],
     [
      "Hidroksifenilasetik asit",
      "cid:127"
     ],
     [
      "4-Hidroksifenilpiruvik asit",
      "cid:979"
     ],
     [
      "6-Hidroksiheksanoik asit",
      "cid:14490"
     ],
     [
      "2-Hidroksiheksanoik asit",
      "cid:99824"
     ],
     [
      "2-Hidroksiizobutirik asit",
      "cid:11671"
     ],
     [
      "3-Hidroksikumarin",
      "cid:13650"
     ],
     [
      "3-(Hidroksimetil)furan-2-karbaldehid",
      "cid:16730373"
     ],
     [
      "4-Hidroksinonenal",
      "cid:5283344"
     ],
     [
      "5-Hidroksipentanoik asit",
      "cid:25945"
     ],
     [
      "(+-)-2-Hidroksipentanoik asit",
      "cid:98009"
     ],
     [
      "3-Hidroksipropil metakrilat",
      "cid:17694"
     ],
     [
      "2-(2-hidroksipropoksi)-1-Propanol",
      "cid:32881"
     ],
     [
      "1-Hidroksisikloheksil fenil keton",
      "cid:70355"
     ],
     [
      "3-Hidroksivalerik asit",
      "cid:107802"
     ],
     [
      "Hinokitiol",
      "cid:3611"
     ],
     [
      "Homovanilik asit",
      "cid:1738"
     ],
     [
      "1,2-İndandion",
      "cid:123358"
     ],
     [
      "1-İndanon",
      "cid:6735"
     ],
     [
      "4-İyodoanizol",
      "cid:69676"
     ],
     [
      "İyodoasetik asit",
      "cid:5240"
     ],
     [
      "2-İyodobenzoik asit",
      "cid:6941"
     ],
     [
      "4-İyodofenol",
      "cid:10894"
     ],
     [
      "İzobutil akrilat",
      "cid:7819"
     ],
     [
      "İzobutil kloroformat",
      "cid:62365"
     ],
     [
      "İzobutilen oksit",
      "cid:11208"
     ],
     [
      "İzokroman",
      "cid:96266"
     ],
     [
      "İzokrotonik asit",
      "cid:643792"
     ],
     [
      "İzokumarin",
      "cid:68108"
     ],
     [
      "İzomaltol",
      "cid:18898"
     ],
     [
      "İzopropiletanediol",
      "cid:7996"
     ],
     [
      "İzopsoralen",
      "cid:10658"
     ],
     [
      "6-Karboksifluoresein",
      "cid:76806"
     ],
     [
      "Karbon tetraflorür",
      "cid:6393"
     ],
     [
      "Karbonik asit",
      "cid:767"
     ],
     [
      "Karbonofluoridik asit",
      "cid:17936736"
     ],
     [
      "Keten",
      "cid:10038"
     ],
     [
      "Klofibrik asit",
      "cid:2797"
     ],
     [
      "Kloranil",
      "cid:8371"
     ],
     [
      "Klorin monoksid",
      "cid:24646"
     ],
     [
      "4-Kloro-1-bütanol",
      "cid:13569"
     ],
     [
      "4-Kloro-1-naftol",
      "cid:11787"
     ],
     [
      "Kloroasetaldehid",
      "cid:33"
     ],
     [
      "Kloroasetil klorür",
      "cid:6577"
     ],
     [
      "2-Kloroasetofenon",
      "cid:10757"
     ],
     [
      "4-Klorobenzaldehid",
      "cid:7726"
     ],
     [
      "2-Klorobenzoik asit",
      "cid:8374"
     ],
     [
      "3-Klorobenzoik asit",
      "cid:447"
     ],
     [
      "2-Klorobifenil",
      "cid:249266"
     ],
     [
      "Klorodiflorometan",
      "cid:6372"
     ],
     [
      "Klorofluorometan",
      "cid:11643"
     ],
     [
      "Klorometanol",
      "cid:34"
     ],
     [
      "Klorometil metil eter",
      "cid:7864"
     ],
     [
      "M-kloroperbenzoik asit",
      "cid:70297"
     ],
     [
      "4-Klorotoluen",
      "cid:7810"
     ],
     [
      "Klorotrifloroetilen",
      "cid:6594"
     ],
     [
      "2-Klorotritil klorür",
      "cid:94524"
     ],
     [
      "Koniferil alkol",
      "cid:1549095"
     ],
     [
      "Kroman",
      "cid:136319"
     ],
     [
      "Kroman-2-ol",
      "cid:11171070"
     ],
     [
      "Kromon",
      "cid:10286"
     ],
     [
      "P-kumaril alkol",
      "cid:5280535"
     ],
     [
      "Kumen hidroperoksid",
      "cid:6629"
     ],
     [
      "(L)-α-Terpineol",
      "cid:443162"
     ],
     [
      "Lignan",
      "cid:261166"
     ],
     [
      "(-)-Linalool",
      "cid:443158"
     ],
     [
      "Lökosiyanidin",
      "cid:71629"
     ],
     [
      "Metakriloil klorür",
      "cid:13528"
     ],
     [
      "Metakrolein",
      "cid:6562"
     ],
     [
      "Metandiol",
      "cid:79015"
     ],
     [
      "Metil fenilglioksalat",
      "cid:84835"
     ],
     [
      "Metil hidrojen karbonat",
      "cid:78579"
     ],
     [
      "Metil hidroperoksid",
      "cid:18199"
     ],
     [
      "Metil kloroformat",
      "cid:6586"
     ],
     [
      "Metil laktat",
      "cid:11040"
     ],
     [
      "Metil vinil eter",
      "cid:7861"
     ],
     [
      "3-Metil-1-buten",
      "cid:11239"
     ],
     [
      "2-Metil-1-buten",
      "cid:11240"
     ],
     [
      "4-Metil-1-penten",
      "cid:12724"
     ],
     [
      "5-Metil-2-heksanon",
      "cid:8034"
     ],
     [
      "1-Metil-4-izopropilsikloheksan",
      "cid:7459"
     ],
     [
      "2-Metilbenzoik asit",
      "cid:8373"
     ],
     [
      "3-Metilbenzoik asit",
      "cid:7418"
     ],
     [
      "Metilheksahidroftalik anhidrit",
      "cid:3016472"
     ],
     [
      "3-Metilheksan",
      "cid:11507"
     ],
     [
      "2-metilhekzan",
      "cid:11582"
     ],
     [
      "2-metilheptan",
      "cid:11594"
     ],
     [
      "3-Metilheptan",
      "cid:11519"
     ],
     [
      "Metilketen",
      "cid:138641"
     ],
     [
      "4-Metiloksibenzil klorür",
      "cid:69993"
     ],
     [
      "2-Metiloktan",
      "cid:18591"
     ],
     [
      "3-metilpentan",
      "cid:7282"
     ],
     [
      "3-Metilsalisilik asit",
      "cid:6738"
     ],
     [
      "Metilsiklopentan",
      "cid:7296"
     ],
     [
      "β-Metilstiren",
      "cid:12500"
     ],
     [
      "α-Metilstiren",
      "cid:7407"
     ],
     [
      "2-Metiltetrahidrofuran",
      "cid:7301"
     ],
     [
      "Metilumbeliferon",
      "cid:10748"
     ],
     [
      "2-Metilundekan",
      "cid:23459"
     ],
     [
      "1-Metoksi-2-propanol",
      "cid:7900"
     ],
     [
      "Metoksiasetik asit",
      "cid:12251"
     ]
    ]
   },
   {
    "title": "Diğer metabolitler (M–V)",
    "items": [
     [
      "Metoksihidroksifenilglikol",
      "cid:10805"
     ],
     [
      "4-Metoksisinamik asit",
      "cid:699414"
     ],
     [
      "4-Metoksistiren",
      "cid:12507"
     ],
     [
      "Monobutil ftalat",
      "cid:8575"
     ],
     [
      "Monoetil karbonat",
      "cid:105349"
     ],
     [
      "1-Naftaldehid",
      "cid:6195"
     ],
     [
      "2-Naftalenekarboksaldehid",
      "cid:6201"
     ],
     [
      "1-Naftil asetat",
      "cid:13247"
     ],
     [
      "2-Naftoik asit",
      "cid:7123"
     ],
     [
      "1,2-Naftokinon",
      "cid:10667"
     ],
     [
      "Neopentil alkol",
      "cid:6404"
     ],
     [
      "Ninhidrin",
      "cid:10236"
     ],
     [
      "5-Nonanon",
      "cid:10405"
     ],
     [
      "O,P'-Dt",
      "cid:13089"
     ],
     [
      "β-OCIMENE, (3E)-",
      "cid:5281553"
     ],
     [
      "Oksiren",
      "cid:160438"
     ],
     [
      "4-Oksobutanoik asit",
      "cid:1112"
     ],
     [
      "4-Oksononanal",
      "cid:156288"
     ],
     [
      "3-Oksopropanoik asit",
      "cid:868"
     ],
     [
      "1,7-oktadien",
      "cid:19460"
     ],
     [
      "Oktan",
      "cid:356"
     ],
     [
      "Oktan-1,1-diol",
      "cid:17828881"
     ],
     [
      "Oktanoat",
      "cid:119389"
     ],
     [
      "Penta-1,3-dien",
      "cid:15301"
     ],
     [
      "1,4-Pentadien-3-on",
      "cid:543199"
     ],
     [
      "Pentafloroetan",
      "cid:9633"
     ],
     [
      "Pentafluorobenzen",
      "cid:9696"
     ],
     [
      "1,1,1,3,3-Pentafluoropropan",
      "cid:68030"
     ],
     [
      "3,5,7,3',4'-Pentahidroksiflavanon",
      "cid:471"
     ],
     [
      "Pentakloroetan",
      "cid:6419"
     ],
     [
      "4-Penten-2-on",
      "cid:83797"
     ],
     [
      "Pentil eter",
      "cid:12743"
     ],
     [
      "Pentilbenzen",
      "cid:10864"
     ],
     [
      "1-O-Pentilgliserol",
      "cid:90819"
     ],
     [
      "Peonol",
      "cid:11092"
     ],
     [
      "Perfluoroheptanoik asit",
      "cid:67818"
     ],
     [
      "Performik asit",
      "cid:66051"
     ],
     [
      "(-)-α-Pinen",
      "cid:440968"
     ],
     [
      "(-)-β-Pinen",
      "cid:440967"
     ],
     [
      "2H-Piran-2-on",
      "cid:68154"
     ],
     [
      "Pkb 126",
      "cid:63090"
     ],
     [
      "Pkb 77",
      "cid:36187"
     ],
     [
      "Proantosiyanidin",
      "cid:108065"
     ],
     [
      "1,2-Propadien-1-on",
      "cid:143780"
     ],
     [
      "Propanediol",
      "cid:134919"
     ],
     [
      "Propenilguaiakol",
      "cid:7338"
     ],
     [
      "Propil eter",
      "cid:8114"
     ],
     [
      "2-Propilakrilik asit",
      "cid:5165043"
     ],
     [
      "Propilbenzen",
      "cid:7668"
     ],
     [
      "Propilen glikol metil eter asetat",
      "cid:7946"
     ],
     [
      "Propilen karbonat",
      "cid:7924"
     ],
     [
      "Propionik anhidrit",
      "cid:31263"
     ],
     [
      "Propionil klorür",
      "cid:62324"
     ],
     [
      "Prosiyanidin B2",
      "cid:122738"
     ],
     [
      "Roz bengal free asit",
      "cid:25474"
     ],
     [
      "Röterin",
      "cid:75049"
     ],
     [
      "(S)-Propan-1,2-diol",
      "cid:439846"
     ],
     [
      "Salisil alkol",
      "cid:5146"
     ],
     [
      "Santen",
      "cid:10720"
     ],
     [
      "Siklobutanon",
      "cid:14496"
     ],
     [
      "Siklododekan",
      "cid:9268"
     ],
     [
      "1,2-Sikloheksanediol",
      "cid:13601"
     ],
     [
      "1,3-Sikloheksanedion",
      "cid:10434"
     ],
     [
      "Sikloheksen oksit",
      "cid:9246"
     ],
     [
      "Siklooktin",
      "cid:137207"
     ],
     [
      "Siklopentadien",
      "cid:7612"
     ],
     [
      "Siklopentanekarboksilik asit",
      "cid:18840"
     ],
     [
      "Siklopentanepropanoik asit",
      "cid:8818"
     ],
     [
      "2-Siklopenten-1-on",
      "cid:13588"
     ],
     [
      "Siklopropen",
      "cid:123173"
     ],
     [
      "Silimarin",
      "cid:5213"
     ],
     [
      "O-Simen",
      "cid:10703"
     ],
     [
      "Sinapil alkol",
      "cid:5280507"
     ],
     [
      "Siringetin",
      "cid:5281953"
     ],
     [
      "Sitrakonik anhidrides",
      "cid:12012"
     ],
     [
      "Skoparon",
      "cid:8417"
     ],
     [
      "Skopoletin",
      "cid:5280460"
     ],
     [
      "Solketal",
      "cid:7528"
     ],
     [
      "Tangeretin",
      "cid:68077"
     ],
     [
      "Teaflavin",
      "cid:135403798"
     ],
     [
      "δ-Terpineol",
      "cid:81722"
     ],
     [
      "2,2',4,4'-Tetrahidroksibenzofenon",
      "cid:8571"
     ],
     [
      "1,2,3,4-Tetraklorobenzen",
      "cid:12463"
     ],
     [
      "1,2,3,4-Tetraklorodibenzo-P-dioksin",
      "cid:35454"
     ],
     [
      "2,3,7,8-Tetraklorodibenzodioksin",
      "cid:15625"
     ],
     [
      "1,1,2,2-tetrakloroetan",
      "cid:6591"
     ],
     [
      "1,1,1,2-Tetrakloroetan",
      "cid:12418"
     ],
     [
      "2,3,4,6-Tetraklorofenol",
      "cid:6028"
     ],
     [
      "Tetrakloroftalik anhidrit",
      "cid:8326"
     ],
     [
      "1-Tetralon",
      "cid:10724"
     ],
     [
      "1,2,3,4-Tetrametilbenzen",
      "cid:10263"
     ],
     [
      "1,1,3,3-Tetretoksipropan",
      "cid:67147"
     ],
     [
      "T-2 Toksin",
      "cid:5284461"
     ],
     [
      "P-Toluik asit",
      "cid:7470"
     ],
     [
      "Tridekan",
      "cid:12388"
     ],
     [
      "Tridekanedioik asit",
      "cid:10458"
     ],
     [
      "1-Tridekanol",
      "cid:8207"
     ],
     [
      "1-Tridesen",
      "cid:17095"
     ],
     [
      "Trifloroetilen",
      "cid:9665"
     ],
     [
      "Trifluoroasetaldehid",
      "cid:65564"
     ],
     [
      "Trifluoroasetik anhidrit",
      "cid:9845"
     ],
     [
      "1,1,1-Trifluoroetan",
      "cid:9868"
     ],
     [
      "Trifluoroiyodometan",
      "cid:16843"
     ],
     [
      "Trifluorometanol",
      "cid:73894"
     ],
     [
      "(Trifluorometil)benzen",
      "cid:7368"
     ],
     [
      "Trifosgen",
      "cid:94429"
     ],
     [
      "2,3,5-Triiyodobenzoik asit",
      "cid:6948"
     ],
     [
      "1,2,4-Triklorobenzen",
      "cid:13"
     ],
     [
      "1,2,3-Triklorobenzen",
      "cid:6895"
     ],
     [
      "1,1,2-Trikloroetan",
      "cid:6574"
     ],
     [
      "2,2,2-Trikloroetanol",
      "cid:8259"
     ],
     [
      "2,3,4-Triklorofenol",
      "cid:27582"
     ],
     [
      "Trikloroflorometan",
      "cid:6389"
     ],
     [
      "1,1,1-Triklorotrifloroetan",
      "cid:9635"
     ],
     [
      "1,2,2-Trimetil-1,3-siklopentanedikarboksilik asit",
      "cid:21491"
     ],
     [
      "1,2,3-Trimetilbenzen",
      "cid:10686"
     ],
     [
      "1,2,4-Trimetilbenzen",
      "cid:7247"
     ],
     [
      "4,6,6-Trimetilbisiklo(3.1.1)hept-3-en-2-on",
      "cid:29025"
     ],
     [
      "1,3,5-Trimetoksibenzen",
      "cid:69301"
     ],
     [
      "Trioksidan",
      "cid:166717"
     ],
     [
      "Trioksiran",
      "cid:16206854"
     ],
     [
      "Tropolon",
      "cid:10789"
     ],
     [
      "α-Tujen",
      "cid:17868"
     ],
     [
      "Umbelliferon",
      "cid:5281426"
     ],
     [
      "Undekan",
      "cid:14257"
     ],
     [
      "Undekanedioik asit",
      "cid:15816"
     ],
     [
      "1-Undesen",
      "cid:13190"
     ],
     [
      "Vinil alkol",
      "cid:11199"
     ],
     [
      "Vinil asetilen",
      "cid:12720"
     ],
     [
      "Vinil bütirat",
      "cid:31247"
     ],
     [
      "Vinil florür",
      "cid:6339"
     ],
     [
      "Vinil sikloheksen dioksit",
      "cid:7833"
     ],
     [
      "4-Vinil-1-sikloheksen",
      "cid:7499"
     ],
     [
      "2-Vinilanizol",
      "cid:61153"
     ],
     [
      "Viniliden florür",
      "cid:6369"
     ],
     [
      "Viniloksiran",
      "cid:13586"
     ],
     [
      "Vinilsikloheksen",
      "cid:17497"
     ],
     [
      "Viteksin",
      "cid:5280441"
     ]
    ]
   },
   {
    "title": "Fosfatlı metabolitler",
    "items": [
     [
      "Asetil fosfat",
      "cid:186"
     ],
     [
      "Bis(2-etilheksil) fosfat",
      "cid:9275"
     ],
     [
      "1,2-Bis(difenilfosfino)etan",
      "cid:74267"
     ],
     [
      "Dietil fosfat",
      "cid:654"
     ],
     [
      "Difenilfosfin",
      "cid:70017"
     ],
     [
      "Dimetil fosfat",
      "cid:13134"
     ],
     [
      "2-Disikloheksilfosfino-2',6'-dimetoksibifenil",
      "cid:11269872"
     ],
     [
      "Fenil fosfat",
      "cid:12793"
     ],
     [
      "Fenilfosfonik asit",
      "cid:15295"
     ],
     [
      "Fosfol",
      "cid:164575"
     ],
     [
      "Fosfor pentoksit",
      "cid:14812"
     ],
     [
      "Fosforik asit, difenil ester",
      "cid:13282"
     ],
     [
      "Fosforil klorür",
      "cid:24813"
     ],
     [
      "Fosforoditiyoik asit",
      "cid:152119"
     ],
     [
      "Fosforus asit",
      "cid:107909"
     ],
     [
      "Fruktoz 1-fosfat",
      "cid:65246"
     ],
     [
      "Fruktoz 2,6-difosfat",
      "cid:105021"
     ],
     [
      "Galaktoz-6-fosfat",
      "cid:99058"
     ],
     [
      "Geranilgeranil pirofosfat",
      "cid:447277"
     ],
     [
      "İnositol, 1-(dihidrogen fosfat)",
      "cid:9"
     ],
     [
      "O-kresil fosfat",
      "cid:6527"
     ],
     [
      "Metafosforik asit",
      "cid:3084658"
     ],
     [
      "Metilfosfonik asit",
      "cid:13818"
     ],
     [
      "Monometil fosfat",
      "cid:13130"
     ],
     [
      "Pirofosfat",
      "cid:644102"
     ],
     [
      "Poli(vinilfosfonik asit)",
      "cid:168725"
     ],
     [
      "Tiyofosforik asit",
      "cid:167254"
     ],
     [
      "Tri-p-kresil fosfat",
      "cid:6529"
     ],
     [
      "Tributilfosfin",
      "cid:13831"
     ],
     [
      "Trietilfosfin",
      "cid:27365"
     ],
     [
      "Trifenil fosfat",
      "cid:8289"
     ],
     [
      "Trifosfat",
      "cid:3440921"
     ],
     [
      "2,4,6-Trimetilbenzoil difenilfosfin oksit",
      "cid:166480"
     ],
     [
      "Tris(2-kloroetil) fosfat",
      "cid:8295"
     ]
    ]
   },
   {
    "title": "Kükürtlü metabolitler",
    "items": [
     [
      "2-Antrakinonesülfonik asit",
      "cid:8552"
     ],
     [
      "1,2-Benzeneditiyol",
      "cid:69370"
     ],
     [
      "Benzenesülfonik asit, dodesil ester",
      "cid:15900"
     ],
     [
      "Bisfenol S",
      "cid:6626"
     ],
     [
      "Bisülfit",
      "cid:104748"
     ],
     [
      "2,2'-Bitiyofen",
      "cid:68120"
     ],
     [
      "1-Dekanetiyol",
      "cid:8917"
     ],
     [
      "Dietil sülfat",
      "cid:6163"
     ],
     [
      "Difenil sülfon",
      "cid:31386"
     ],
     [
      "Difenil sülfür",
      "cid:8766"
     ],
     [
      "4,5-Dihidroksi-1,3-benzenedisülfonik asit",
      "cid:9002"
     ],
     [
      "1,2-Dihidroksiantrakinon-3-sülfonik asit",
      "cid:8534"
     ],
     [
      "2,3-Dihidrotiyofen",
      "cid:136880"
     ],
     [
      "2,3-Dimerkaptopropan-1-ol tributirat",
      "cid:194061"
     ],
     [
      "Dimetilsülfonioasetat",
      "cid:160765"
     ],
     [
      "1,3,2-Dioksatiyolan, 2,2-dioksit",
      "cid:14075"
     ],
     [
      "1,3-Ditiyan",
      "cid:10451"
     ],
     [
      "Ditiyonus asit",
      "cid:24490"
     ],
     [
      "Divinil sülfon",
      "cid:6496"
     ],
     [
      "Divinil sülfür",
      "cid:12321"
     ],
     [
      "1-Dodekanesülfonik asit",
      "cid:15192"
     ],
     [
      "Dodesilbenzenesulfonik asit",
      "cid:25457"
     ],
     [
      "1,2-Etanedisülfonik asit",
      "cid:8032"
     ],
     [
      "Etil ksantat",
      "cid:8823"
     ],
     [
      "Etil metanesülfonat",
      "cid:6113"
     ],
     [
      "Etil sülfat",
      "cid:6004"
     ],
     [
      "Fenilmetilsülfonil florür",
      "cid:4784"
     ],
     [
      "Fenol sülfat",
      "cid:74426"
     ],
     [
      "O-fenolsülfonik asit",
      "cid:11867"
     ],
     [
      "Fentiklor",
      "cid:7329"
     ],
     [
      "Heksadekanetiyol",
      "cid:18015"
     ],
     [
      "1-Heptanesülfonik asit",
      "cid:89829"
     ],
     [
      "Hidrojen tiyoperoksid",
      "cid:447587"
     ],
     [
      "İsetiyonik asit",
      "cid:7866"
     ],
     [
      "Karbonil sülfür",
      "cid:10039"
     ],
     [
      "Karbonotiyoik asit",
      "cid:117859"
     ],
     [
      "Klorsülfonik asit",
      "cid:24638"
     ],
     [
      "Kükürt trioksit",
      "cid:24682"
     ],
     [
      "Kükürtlü asit",
      "cid:1100"
     ],
     [
      "1,3,2Lambda~6~-dioksatiyetan-2,2-dion",
      "cid:18669359"
     ],
     [
      "6-Merkapto-1-heksanol",
      "cid:560126"
     ],
     [
      "4-Merkaptobenzoik asit",
      "cid:95738"
     ],
     [
      "(+-)-Merkaptosuksinik asit",
      "cid:6268"
     ],
     [
      "Metil metanesülfonat",
      "cid:4156"
     ],
     [
      "Monometil sülfat",
      "cid:6412"
     ],
     [
      "1-Naftalenesülfonik asit",
      "cid:6812"
     ],
     [
      "1-Oktanesülfonik asit",
      "cid:49939"
     ],
     [
      "1-Oktanetiyol",
      "cid:8144"
     ],
     [
      "1-Pentanesülfonik asit",
      "cid:89827"
     ],
     [
      "Perfluorobutanesülfonik asit",
      "cid:67815"
     ],
     [
      "Perfluorooktanesülfonik asit",
      "cid:74483"
     ],
     [
      "Peroksidisülfürik asit",
      "cid:24413"
     ],
     [
      "Propan sulton",
      "cid:14264"
     ],
     [
      "1-Propanesülfonik asit",
      "cid:78938"
     ],
     [
      "Santonoks",
      "cid:7308"
     ],
     [
      "Stirenesülfonik asit",
      "cid:168625"
     ],
     [
      "4-Stirenesülfonik asit",
      "cid:75905"
     ],
     [
      "Sülfinil",
      "cid:114845"
     ],
     [
      "Sülfoksid",
      "cid:8442"
     ],
     [
      "Sülfonetilmetan",
      "cid:6433"
     ],
     [
      "Sülfosalisilik asit",
      "cid:7322"
     ],
     [
      "Sülfosuksinik asit monosodyum salt",
      "cid:21220"
     ],
     [
      "Sülfuril klorür",
      "cid:24648"
     ],
     [
      "Tetrahidrotiyofen",
      "cid:1127"
     ],
     [
      "Tetratiyafulvalen",
      "cid:99451"
     ],
     [
      "Tiiran",
      "cid:9865"
     ],
     [
      "Timol mavisi",
      "cid:65565"
     ],
     [
      "2-Tiyofenekarboksaldehid",
      "cid:7364"
     ],
     [
      "2-Tiyofenekarboksilik asit",
      "cid:10700"
     ],
     [
      "Tiyogliserol",
      "cid:7291"
     ],
     [
      "Tiyoksanten",
      "cid:67495"
     ],
     [
      "Tiyoksanton",
      "cid:10295"
     ],
     [
      "Tiyonil klorür",
      "cid:24386"
     ],
     [
      "Triterpenes",
      "cid:451674"
     ]
    ]
   },
   {
    "title": "Lipitler ve yağ asidi türevleri (A–İ)",
    "items": [
     [
      "A farnesol",
      "cid:3327"
     ],
     [
      "Aldehit",
      "cid:6449839"
     ],
     [
      "Alternariol",
      "cid:5359485"
     ],
     [
      "N-(2-Amino-1-hidroksi-4-metilpentiliden)triptofan",
      "cid:329275"
     ],
     [
      "3-Amino-9-etilkarbazol",
      "cid:8588"
     ],
     [
      "2-Aminoantrasen",
      "cid:11937"
     ],
     [
      "2-Aminooktadek-4-en-1,3-diol",
      "cid:1104"
     ],
     [
      "Antrasenedion",
      "cid:101219"
     ],
     [
      "Antrasenekarboksaldehid",
      "cid:35864"
     ],
     [
      "9-Antrasenekarboksilik asit",
      "cid:2201"
     ],
     [
      "Antron",
      "cid:7018"
     ],
     [
      "Aporfin",
      "cid:114911"
     ],
     [
      "(-)-Arktigenin",
      "cid:64981"
     ],
     [
      "2-Asetilaminofluoren",
      "cid:5897"
     ],
     [
      "N-Asetilprokainamit",
      "cid:4342"
     ],
     [
      "2,2'-Azobis(2,4-dimetilvaleronitril)",
      "cid:91537"
     ],
     [
      "Batokuproin",
      "cid:65149"
     ],
     [
      "Bempedoik asit",
      "cid:10472693"
     ],
     [
      "BENZ(a)ANTHRACENE",
      "cid:5954"
     ],
     [
      "Benz(a)antrasen, 1,2-dimetil-",
      "cid:156645"
     ],
     [
      "Benz(a)antrasen, 9,10-dimetil-",
      "cid:42742"
     ],
     [
      "Benzantron",
      "cid:6697"
     ],
     [
      "Benzatin",
      "cid:8793"
     ],
     [
      "1,4-Benzenediamin, N-(1,3-dimetilbutil)-N'-fenil-",
      "cid:13101"
     ],
     [
      "Benzidin, tetrametil-",
      "cid:3034398"
     ],
     [
      "N-Benzilfenetilamin",
      "cid:65055"
     ],
     [
      "1-Benzilizokinolin",
      "cid:23345"
     ],
     [
      "Benzilizokinolines",
      "cid:22169421"
     ],
     [
      "Benzo(a)piren-7,8-dihidrodiol 9,10-epoksid",
      "cid:41322"
     ],
     [
      "Benzo(B)fluoranten",
      "cid:9153"
     ],
     [
      "Benzo(E)piren",
      "cid:9128"
     ],
     [
      "Benzo(ghi)perilen",
      "cid:9117"
     ],
     [
      "Benzo(K)fluoranten",
      "cid:9158"
     ],
     [
      "Benzofurans",
      "cid:253613"
     ],
     [
      "Benzoik anhidrit",
      "cid:7167"
     ],
     [
      "(1,1'-bifenil)-4,4'-Dikarboksilik asit",
      "cid:13084"
     ],
     [
      "1,1'-Binaftil",
      "cid:11789"
     ],
     [
      "1,7-Bis(4-hidroksi-3-metoksifenil)-1,6-heptadien-3,5-dion",
      "cid:2889"
     ],
     [
      "1,4-Bis(5-fenil-2-oksazolil)benzen",
      "cid:15732"
     ],
     [
      "4,4'-Bis(9H-karbazol-9-il)bifenil",
      "cid:11248716"
     ],
     [
      "Bisbenzimidazol",
      "cid:2392"
     ],
     [
      "Bisfenol A dimetakrilat",
      "cid:76739"
     ],
     [
      "Bisfenol B",
      "cid:66166"
     ],
     [
      "Bisinkoninik asit",
      "cid:71068"
     ],
     [
      "Bütil benzil ftalat",
      "cid:2347"
     ],
     [
      "4,4'-Bütilidenebis(3-metil-6-tert-bütilfenol)",
      "cid:6815"
     ],
     [
      "CA 4DP;CA 4P;kombretastatin A4 dizodyum fosfat",
      "cid:335929"
     ],
     [
      "9-Cis retinol",
      "cid:1071"
     ],
     [
      "Dehidroabietik asit",
      "cid:94391"
     ],
     [
      "Dekstrorfan",
      "cid:5360697"
     ],
     [
      "Desmosterol",
      "cid:439577"
     ],
     [
      "DIBENZ(a,h)ANTHRACENE",
      "cid:5889"
     ],
     [
      "Di-o-tolilguanidin",
      "cid:7333"
     ],
     [
      "2,6-Di-tert-bütil-4-etilfenol",
      "cid:20087"
     ],
     [
      "3-(3',5'-Di-tert-bütil-4'-hidroksifenil)propionik asit",
      "cid:88389"
     ],
     [
      "2,4-Di-tert-bütilfenol",
      "cid:7311"
     ],
     [
      "Dialil ftalat",
      "cid:8560"
     ],
     [
      "4',6-Diamidino-2-fenilindol",
      "cid:2954"
     ],
     [
      "Dianisidin",
      "cid:8411"
     ],
     [
      "Dibenzilamin",
      "cid:7656"
     ],
     [
      "Dibenziliden aseton",
      "cid:95417"
     ],
     [
      "Dibenzo-18-krovn-6",
      "cid:26541"
     ],
     [
      "Dibutil adipat",
      "cid:7784"
     ],
     [
      "Dietilstilbesterol",
      "cid:3054"
     ],
     [
      "4,7-Difenil-1,10-fenantrolin",
      "cid:72812"
     ],
     [
      "Difenilasetilen",
      "cid:10390"
     ],
     [
      "Difenilmetan-2,2'-diizosiyanat",
      "cid:62450"
     ],
     [
      "3-(difenilmetoksi)-8-Metil-8-azabisiklo(3.2.1)oktan",
      "cid:2344"
     ],
     [
      "2,5-Difeniloksazol",
      "cid:7105"
     ],
     [
      "Difenilsiklopropenon",
      "cid:65057"
     ],
     [
      "22,23-Dihidrobrasikasterol",
      "cid:5283637"
     ],
     [
      "Dihidroetidyum",
      "cid:128682"
     ],
     [
      "2,3-Dihidroflavon-3-ol",
      "cid:147806"
     ],
     [
      "Dihidrokapsaisin",
      "cid:107982"
     ],
     [
      "3,8-Dihidroksi-1-metilantrakinon-2-karboksilik asit",
      "cid:14379528"
     ],
     [
      "4',7-Dihidroksi-3,4-dihidroizoflavon",
      "cid:382975"
     ],
     [
      "4',7-Dihidroksiflavanon",
      "cid:1889"
     ],
     [
      "[2-(3,4-Dihidroksioksolan-2-il)-2-hidroksietil] dodekanoat",
      "cid:347468"
     ],
     [
      "Dihidromorfin",
      "cid:5359421"
     ],
     [
      "20α-Dihidroprogesteron",
      "cid:8956"
     ],
     [
      "3,3'-Diindolilmetan",
      "cid:3071"
     ],
     [
      "Diizobutil ftalat",
      "cid:6782"
     ],
     [
      "[Diizosiyanato(fenil)metil]benzen",
      "cid:82312"
     ],
     [
      "Dikaprilil eter",
      "cid:12399"
     ],
     [
      "Dikumil peroksit",
      "cid:6641"
     ],
     [
      "2,9-Dimetil-1,10-fenantrolin",
      "cid:65237"
     ],
     [
      "7,12-Dimetilbenz(a)antrasen",
      "cid:6001"
     ],
     [
      "5,6-Dimetilksantenon-4-asetik asit",
      "cid:123964"
     ],
     [
      "Dioktilamin",
      "cid:3094"
     ],
     [
      "Disikloheksil ftalat",
      "cid:6777"
     ],
     [
      "Ditirozin",
      "cid:107904"
     ],
     [
      "Dizoksaril",
      "cid:55717"
     ],
     [
      "Dodesilbenzen",
      "cid:31237"
     ],
     [
      "2-(Dodesiloksi)etanol",
      "cid:24750"
     ],
     [
      "Dokosapentenoik asit",
      "cid:5497182"
     ],
     [
      "Dokosapentenoik asit",
      "cid:3035421"
     ],
     [
      "(E,Z)-Tamoksifen",
      "cid:5376"
     ],
     [
      "5,8,11,14,17-Eikosapentenoik asit",
      "cid:3209"
     ],
     [
      "Eikosapentenoik asit",
      "cid:135002"
     ],
     [
      "5,8,11,14-Eikosatetrainoik asit",
      "cid:1780"
     ],
     [
      "5,8,11,14-Eikosatetrenoik asit, (5Z,8Z,11Z,14Z)-",
      "cid:231"
     ],
     [
      "8,11,14-Eikosatrienoik asit",
      "cid:3011"
     ],
     [
      "Ekuol",
      "cid:91469"
     ],
     [
      "Elakridar",
      "cid:119373"
     ],
     [
      "Eleostearik asit",
      "cid:93077"
     ],
     [
      "8-Epi-prostaglandin F2α",
      "cid:5282263"
     ],
     [
      "Erdafitinib",
      "cid:67462786"
     ],
     [
      "(+)-Eriyodiktiol",
      "cid:440735"
     ],
     [
      "Ester",
      "cid:165217"
     ],
     [
      "9,10-Fenantrenedion",
      "cid:6763"
     ],
     [
      "Fenazozin",
      "cid:14707"
     ],
     [
      "N-Fenil-1-naftalinamin",
      "cid:7013"
     ],
     [
      "N-Fenil-2-naftilamin",
      "cid:8679"
     ],
     [
      "2-Fenilasetofenon",
      "cid:9948"
     ],
     [
      "2-Fenilindol",
      "cid:13698"
     ],
     [
      "Fitanik asit",
      "cid:26840"
     ],
     [
      "Flavan",
      "cid:94156"
     ],
     [
      "3-Flavanol",
      "cid:3707243"
     ],
     [
      "Flavanon",
      "cid:10251"
     ],
     [
      "Flavonol",
      "cid:11349"
     ],
     [
      "Fluoranten",
      "cid:9154"
     ],
     [
      "Fluoresin",
      "cid:68205"
     ],
     [
      "Fluoreskamin",
      "cid:37927"
     ],
     [
      "Galangin",
      "cid:5281616"
     ],
     [
      "Galunisertib",
      "cid:10090485"
     ],
     [
      "Germakren D",
      "cid:5317570"
     ],
     [
      "Gilteritinib",
      "cid:49803313"
     ],
     [
      "Glabridin",
      "cid:124052"
     ],
     [
      "Glisitein",
      "cid:5317750"
     ],
     [
      "Heksadekanamit",
      "cid:69421"
     ],
     [
      "Heksadekanedioik asit",
      "cid:10459"
     ],
     [
      "1-Heksadesen",
      "cid:12395"
     ],
     [
      "9-Heksadesenoik asit",
      "cid:4668"
     ],
     [
      "Heksadesenoik asit",
      "cid:5282743"
     ],
     [
      "Heksadesilamin",
      "cid:8926"
     ],
     [
      "2,6,10,15,19,23-Heksametiltetrakosa-2,6,10,14,18,22-heksen",
      "cid:1105"
     ],
     [
      "Heptadekan",
      "cid:12398"
     ],
     [
      "1-Heptadesen",
      "cid:23217"
     ],
     [
      "15S-HETE",
      "cid:5280724"
     ],
     [
      "20-HETE",
      "cid:5283157"
     ],
     [
      "Hidrazin, 1,1-difenil-2-(2,4,6-trinitrofenil)-",
      "cid:74358"
     ],
     [
      "Hidrogenated mdi",
      "cid:21202"
     ],
     [
      "5-Hidroksi-1-(4-hidroksi-3-metoksifenil)dekan-3-on",
      "cid:3473"
     ],
     [
      "N-((4-Hidroksi-3-metoksifenil)metil)-8-metilnon-6-enamit",
      "cid:2548"
     ],
     [
      "1-Hidroksiantrakinon",
      "cid:8512"
     ],
     [
      "2-Hidroksiestradiol",
      "cid:247304"
     ],
     [
      "5-(2-(4-Hidroksifenil)etenil)benzen-1,3-diol",
      "cid:5056"
     ],
     [
      "1-Hidroksipiren",
      "cid:21387"
     ],
     [
      "25-Hidroksivitamin D2",
      "cid:5710148"
     ],
     [
      "İmperatorin",
      "cid:10212"
     ]
    ]
   },
   {
    "title": "Lipitler ve yağ asidi türevleri (İ–Z)",
    "items": [
     [
      "İndeno(1,2,3-kd)piren",
      "cid:9131"
     ],
     [
      "İndofenol blue",
      "cid:67235"
     ],
     [
      "1H-İndol-4,6-dikarboksimidamit, 2-fenil-",
      "cid:156646"
     ],
     [
      "İzofukosterol",
      "cid:5281326"
     ],
     [
      "6-İzokodein",
      "cid:2828"
     ],
     [
      "İzopenteniladenozin",
      "cid:24405"
     ],
     [
      "İzovinkamin",
      "cid:5668"
     ],
     [
      "δ-Kadinen",
      "cid:441005"
     ],
     [
      "α-Kadinen, (+)-",
      "cid:12306048"
     ],
     [
      "Kafeik asit fenetil ester",
      "cid:5281787"
     ],
     [
      "Kalikosin",
      "cid:5280448"
     ],
     [
      "Kaliks(4)aren",
      "cid:11740710"
     ],
     [
      "Kalkon",
      "cid:637760"
     ],
     [
      "Kamazulen",
      "cid:10719"
     ],
     [
      "(+-)-Kamptotesin",
      "cid:2538"
     ],
     [
      "7-Ketokolesterol",
      "cid:91474"
     ],
     [
      "6-Ketoprostaglandin F1 α",
      "cid:5280888"
     ],
     [
      "Kinizarin",
      "cid:6688"
     ],
     [
      "3-Kinuklidinil benzilat",
      "cid:23056"
     ],
     [
      "Koelenterazin",
      "cid:135445694"
     ],
     [
      "Koenzim Q2",
      "cid:5280346"
     ],
     [
      "Kolest-4-en-3-on",
      "cid:91477"
     ],
     [
      "Kolest-5-en",
      "cid:440663"
     ],
     [
      "Koprostanol",
      "cid:221122"
     ],
     [
      "Krisofanol",
      "cid:10208"
     ],
     [
      "Kuprizon",
      "cid:9723"
     ],
     [
      "β-Lapakon",
      "cid:3885"
     ],
     [
      "Laurik asit dietanolamit",
      "cid:8430"
     ],
     [
      "Lauril metakrilat",
      "cid:8906"
     ],
     [
      "Laurildimetilamin",
      "cid:8168"
     ],
     [
      "Levometorfan",
      "cid:5362449"
     ],
     [
      "Linolelaidik asit",
      "cid:5282457"
     ],
     [
      "Linseed asit",
      "cid:860"
     ],
     [
      "Lipoksin A4",
      "cid:5280914"
     ],
     [
      "Losoksantron",
      "cid:72116"
     ],
     [
      "Magenta baz",
      "cid:12448"
     ],
     [
      "Mangostin",
      "cid:5281650"
     ],
     [
      "Melanins",
      "cid:6325610"
     ],
     [
      "Metil linoleat",
      "cid:5284421"
     ],
     [
      "1-Metil-1,2-dihidrobenzo[j]aseantrilen",
      "cid:299006"
     ],
     [
      "9-Metil-3-oksa-9-azatrisiklo(3.3.1.02,4)nonan-7-il tropat",
      "cid:5184"
     ],
     [
      "3-(4'-Metilbenziliden)kamfor",
      "cid:37563"
     ],
     [
      "5,10-Metilen-THF",
      "cid:135402041"
     ],
     [
      "2,2'-Metilenebis(4-etil-6-tert-bütilfenol)",
      "cid:6928"
     ],
     [
      "2,2'-Metilenebis(4-metil-6-tert-bütilfenol)",
      "cid:8398"
     ],
     [
      "1-Metiletil 11-metoksi-3,7,11-trimetil-2,4-dodekadienoat",
      "cid:38532"
     ],
     [
      "1-((1-Metiletil)amino)-3-(2-propilfenoksi)-2-propanol",
      "cid:43216"
     ],
     [
      "16-Metilheptadekanoik asit",
      "cid:21859"
     ],
     [
      "3-Metilkolantren",
      "cid:1674"
     ],
     [
      "2-Metiltetradekan",
      "cid:15268"
     ],
     [
      "Metotreksat, (A+-)-",
      "cid:4112"
     ],
     [
      "Mono(2-etilheksil) ftalat",
      "cid:20393"
     ],
     [
      "Mopidamol",
      "cid:26172"
     ],
     [
      "Mpep",
      "cid:3025961"
     ],
     [
      "N,N,N',N'-Tetrametilbenzidin",
      "cid:9702"
     ],
     [
      "Nafamostat",
      "cid:4413"
     ],
     [
      "Nandrolon dekanoat",
      "cid:9677"
     ],
     [
      "(+-)-Naringenin",
      "cid:932"
     ],
     [
      "Nil red",
      "cid:65182"
     ],
     [
      "2-Nitrofenil oktil eter",
      "cid:169952"
     ],
     [
      "1-Nitropiren",
      "cid:21694"
     ],
     [
      "4-Nonilfenol",
      "cid:1752"
     ],
     [
      "Nonilfenol monoetoksilat",
      "cid:171092"
     ],
     [
      "Norgestimat",
      "cid:6540478"
     ],
     [
      "Normorfin",
      "cid:5462508"
     ],
     [
      "Npk151250",
      "cid:122325"
     ],
     [
      "Npk216413",
      "cid:3884"
     ],
     [
      "8-OH-Dpat",
      "cid:1220"
     ],
     [
      "12-Okso-fitodienoik asit",
      "cid:5280411"
     ],
     [
      "Oktadeka-6,9,12-trienoik asit",
      "cid:3453"
     ],
     [
      "Oktadekadienoat",
      "cid:5312457"
     ],
     [
      "9,12-Oktadekadienoik asit",
      "cid:3931"
     ],
     [
      "Oktadekan",
      "cid:11635"
     ],
     [
      "9-Oktadesen-1-amin",
      "cid:8219"
     ],
     [
      "9-Oktadesenamit",
      "cid:1930"
     ],
     [
      "9-Oktadesenoik asit",
      "cid:965"
     ],
     [
      "N-oktilfenol",
      "cid:13700"
     ],
     [
      "4-N-oktilfenol",
      "cid:15730"
     ],
     [
      "4-tert-Oktilfenol",
      "cid:8814"
     ],
     [
      "Olmesartan medoksomil",
      "cid:130881"
     ],
     [
      "Osteoprotegerin",
      "cid:4378574"
     ],
     [
      "Ostol",
      "cid:10228"
     ],
     [
      "Pemetreksed, (R)-",
      "cid:135565230"
     ],
     [
      "1-Pentadesen",
      "cid:25913"
     ],
     [
      "Pentosidin",
      "cid:119593"
     ],
     [
      "Perilen",
      "cid:9142"
     ],
     [
      "Pgj2",
      "cid:5280884"
     ],
     [
      "Pigment red 18",
      "cid:77102"
     ],
     [
      "Pimobendan",
      "cid:4823"
     ],
     [
      "(+-)-Pinoresinol",
      "cid:234817"
     ],
     [
      "Piperlongumin",
      "cid:637858"
     ],
     [
      "Piperoksan",
      "cid:6040"
     ],
     [
      "Pregnanediol",
      "cid:219833"
     ],
     [
      "Pristan",
      "cid:15979"
     ],
     [
      "Proadifen",
      "cid:4910"
     ],
     [
      "2-Propenoik asit, 3-(4-metoksifenil)-, 2-etilheksil ester",
      "cid:21630"
     ],
     [
      "Proton spong",
      "cid:88675"
     ],
     [
      "Rein",
      "cid:10168"
     ],
     [
      "Reten",
      "cid:10222"
     ],
     [
      "Retikulin",
      "cid:439653"
     ],
     [
      "Retinal",
      "cid:1070"
     ],
     [
      "11-cis-Retinal",
      "cid:5280490"
     ],
     [
      "Retinil ester",
      "cid:5460164"
     ],
     [
      "Rotundin",
      "cid:5417"
     ],
     [
      "(-)-Sekoizolarisiresinol",
      "cid:65373"
     ],
     [
      "Siklazozin",
      "cid:19143"
     ],
     [
      "Sikloartenol",
      "cid:92110"
     ],
     [
      "Sikloheksil karbamik asit 3'-karbamoilbifenil-3-il ester",
      "cid:1383884"
     ],
     [
      "Silomilast",
      "cid:151170"
     ],
     [
      "Sinkonan-9-ol, 6'-metoksi-, (8α,9R)-",
      "cid:1065"
     ],
     [
      "γ-Sitosterol",
      "cid:457801"
     ],
     [
      "Skembl149050",
      "cid:521661"
     ],
     [
      "Skf 38393",
      "cid:1242"
     ],
     [
      "Solvent ielov 34",
      "cid:10298"
     ],
     [
      "Spatulenol",
      "cid:92231"
     ],
     [
      "Staurosporin hkl",
      "cid:5279"
     ],
     [
      "Sterigmatosistin",
      "cid:5284457"
     ],
     [
      "Tal-oil rosin",
      "cid:90895"
     ],
     [
      "Talvin",
      "cid:4736"
     ],
     [
      "Tanşinon iia",
      "cid:164676"
     ],
     [
      "Tazemetostat",
      "cid:66558664"
     ],
     [
      "P-terfenil",
      "cid:7115"
     ],
     [
      "O-Terfenil",
      "cid:6766"
     ],
     [
      "M-Terfenil",
      "cid:7076"
     ],
     [
      "Tetradek-9-enoik asit",
      "cid:68344"
     ],
     [
      "Tetradekanedioik asit",
      "cid:13185"
     ],
     [
      "1-Tetradesen",
      "cid:14260"
     ],
     [
      "Tetradesilamin",
      "cid:16217"
     ],
     [
      "5,10,15,20-Tetrafenil-21,22-dihidroporfirin",
      "cid:70186"
     ],
     [
      "Tetrafeniletilen",
      "cid:69437"
     ],
     [
      "5,6,7,8-Tetrahidrofolik asit",
      "cid:135402046"
     ],
     [
      "25,26,27,28-Tetrahidroksikaliks(4)aren",
      "cid:562409"
     ],
     [
      "3,3',5,5'-Tetrametilbenzidin",
      "cid:41206"
     ],
     [
      "Tetrametilrodamin",
      "cid:9952143"
     ],
     [
      "O-tolidin",
      "cid:8413"
     ],
     [
      "Tonalid",
      "cid:89440"
     ],
     [
      "Trietilen glikol dimetakrilat",
      "cid:7979"
     ],
     [
      "Trifeniletilen",
      "cid:6025"
     ],
     [
      "3,7,11-Trimetil-1,6,10-dodekatrien",
      "cid:53749880"
     ],
     [
      "2,4,6-Tris((dimetilamino)metil)fenol",
      "cid:7026"
     ],
     [
      "2,4,6-Tris(2'-piridil)-1,3,5-triazin",
      "cid:77258"
     ],
     [
      "Tromboksan",
      "cid:114873"
     ],
     [
      "Tromboksan B2",
      "cid:5283137"
     ],
     [
      "Tukatinib",
      "cid:51039094"
     ],
     [
      "UV-328",
      "cid:33263"
     ],
     [
      "Vai 100635",
      "cid:5684"
     ],
     [
      "cis-Vaksenik asit",
      "cid:5282761"
     ],
     [
      "Vesnarinon",
      "cid:5663"
     ],
     [
      "Zanubrutinib",
      "cid:135565884"
     ]
    ]
   },
   {
    "title": "Nükleotitler ve fosfatlı metabolitler",
    "items": [
     [
      "Adenozin 3'-fosfat",
      "cid:41211"
     ],
     [
      "2-Amino-4-fosfonobutanoik asit",
      "cid:2207"
     ],
     [
      "2-Amino-5-fosfonovalerik asit",
      "cid:1216"
     ],
     [
      "Aminofosfonik asit",
      "cid:65107"
     ],
     [
      "(Aminometil)fosfonik asit",
      "cid:14017"
     ],
     [
      "Aminotrimetilen fosfonik asit",
      "cid:16698"
     ],
     [
      "2-Amonio-3-{[(2-amonioetoksi)fosfinato]oksi}propanoat",
      "cid:25201528"
     ],
     [
      "Damp",
      "cid:12599"
     ],
     [
      "2'-Deoksisitidin-5'-monofosfat",
      "cid:13945"
     ],
     [
      "Etilenediaminetetra(metilenefosfonik asit)",
      "cid:15025"
     ],
     [
      "Fikoeritrin",
      "cid:238"
     ],
     [
      "5-Fluorodeoksiuridin monofosfat",
      "cid:8642"
     ],
     [
      "3'-Fosfoadenozin 5'-fosfosülfat",
      "cid:10214"
     ],
     [
      "Fosforamit",
      "cid:123317"
     ],
     [
      "Fosfoserin",
      "cid:106"
     ],
     [
      "Gliserofosfoetanolamin",
      "cid:123874"
     ],
     [
      "Heksametilfosforamit",
      "cid:12679"
     ],
     [
      "3-(2-Karboksipiperazin-4-il)propil-1-fosfonik asit",
      "cid:1228"
     ],
     [
      "NADP nikotinamit-adenin-dinukleotid fosfat",
      "cid:5886"
     ],
     [
      "Neridronat",
      "cid:71237"
     ],
     [
      "Nikotinamit mononukleotid",
      "cid:14180"
     ],
     [
      "Piridoksamin 5'-fosfat",
      "cid:1053"
     ],
     [
      "Siyanofos",
      "cid:17522"
     ],
     [
      "Skembl27566251",
      "cid:6323481"
     ],
     [
      "Treonin fosfat",
      "cid:3246323"
     ],
     [
      "Trietilenefosforamit",
      "cid:11016"
     ]
    ]
   },
   {
    "title": "Şekerler ve şeker türevleri",
    "items": [
     [
      "trans-Akonitik asit",
      "cid:444212"
     ],
     [
      "Amilodekstrin",
      "cid:439341"
     ],
     [
      "1,5-Anhidroglusitol",
      "cid:64960"
     ],
     [
      "1,5-Anhidroheksitol",
      "cid:219984"
     ],
     [
      "D-Arabitol",
      "cid:94154"
     ],
     [
      "L-Arabitol",
      "cid:439255"
     ],
     [
      "Astragalin",
      "cid:5282102"
     ],
     [
      "Aukubin",
      "cid:91458"
     ],
     [
      "Baikalin",
      "cid:64982"
     ],
     [
      "1,2,3-Benzenetrikarboksilik asit",
      "cid:11288"
     ],
     [
      "Bis(2-hidroksietil) tereftalat",
      "cid:13739"
     ],
     [
      "2-Butenedioik asit",
      "cid:723"
     ],
     [
      "2-Butenedioik asit metil ester",
      "cid:61799"
     ],
     [
      "2-Bütinedioik asit",
      "cid:371"
     ],
     [
      "Dehidroasetik asit",
      "cid:122903"
     ],
     [
      "6-Deoksi-heksoz",
      "cid:840"
     ],
     [
      "6-Deoksiheksoz",
      "cid:220001"
     ],
     [
      "Dietil 2-butenedioat",
      "cid:12201"
     ],
     [
      "Diglikolik asit",
      "cid:8088"
     ],
     [
      "2,5-Dihidroksibenzoik asit",
      "cid:3469"
     ],
     [
      "3,5-Dihidroksibenzoik asit",
      "cid:7424"
     ],
     [
      "Dikarbonik asit",
      "cid:153747"
     ],
     [
      "Dimetil but-2-enedioat",
      "cid:12215"
     ],
     [
      "Dimetil maleat",
      "cid:5271565"
     ],
     [
      "3,5-Dioksoheksanoik asit",
      "cid:5459844"
     ],
     [
      "DL-Arabinoz",
      "cid:854"
     ],
     [
      "D-Eritro-heks-2-enonik asit, γ-lakton",
      "cid:54676860"
     ],
     [
      "Etilen glikol diakrilat",
      "cid:75282"
     ],
     [
      "Etilmalonik asit",
      "cid:11756"
     ],
     [
      "4-Etoksi-4-oksobut-2-enoik asit",
      "cid:41331"
     ],
     [
      "β-D-Fruktoz",
      "cid:439709"
     ],
     [
      "2,5-Furandikarboksilik asit",
      "cid:76720"
     ],
     [
      "Galaktitol",
      "cid:11850"
     ],
     [
      "β-D-Galaktopiranoz",
      "cid:439353"
     ],
     [
      "β-D-Galaktopiranozit, metil",
      "cid:2108"
     ],
     [
      "Galaktopiranuronik asit, D-",
      "cid:152867"
     ],
     [
      "Galaktoz",
      "cid:439357"
     ],
     [
      "Glikol diglisidil eter",
      "cid:16683"
     ],
     [
      "Glisero-galakto-heptoz",
      "cid:219662"
     ],
     [
      "Glitukan:G09597LJ",
      "cid:24749"
     ],
     [
      "Glitukan:G32196CC",
      "cid:5176753"
     ],
     [
      "D-Gluko-heptonik asit, (2ksi)-",
      "cid:101713"
     ],
     [
      "α-D-Glukuronik asit",
      "cid:444791"
     ],
     [
      "Glutakonik asit",
      "cid:5280498"
     ],
     [
      "D-Gulonik asit",
      "cid:152304"
     ],
     [
      "2,4-Heksadienedioik asit, (2Z,4Z)-",
      "cid:310"
     ],
     [
      "Heksitol",
      "cid:453"
     ],
     [
      "Heksuronik asit",
      "cid:610"
     ],
     [
      "(+-)-2-Hidroksiglutarik asit",
      "cid:43"
     ],
     [
      "Hiperozit",
      "cid:5281643"
     ],
     [
      "İduronik asit",
      "cid:18845"
     ],
     [
      "Kelidonik asit",
      "cid:7431"
     ],
     [
      "(-)-Kikorik asit",
      "cid:5281764"
     ],
     [
      "Korismik asit",
      "cid:12039"
     ],
     [
      "Kuersitrin",
      "cid:5280459"
     ],
     [
      "α-D-Laktoz",
      "cid:84571"
     ],
     [
      "Levoglukosan",
      "cid:2724705"
     ],
     [
      "Luteolin 7-O-glukozit",
      "cid:5280637"
     ],
     [
      "D-Malik asit",
      "cid:92824"
     ],
     [
      "α-Maltotrioz",
      "cid:192826"
     ],
     [
      "Manuronik asit",
      "cid:81264"
     ],
     [
      "(+)-Melezitoz",
      "cid:92817"
     ],
     [
      "Mesakonik asit",
      "cid:638129"
     ],
     [
      "Metil etil keton peroksit",
      "cid:3672772"
     ],
     [
      "Metil galat",
      "cid:7428"
     ],
     [
      "Metilbutenedioik asit",
      "cid:874"
     ],
     [
      "Monometil maleat",
      "cid:5354456"
     ],
     [
      "cis,cis-Mukonik asit",
      "cid:5280518"
     ],
     [
      "Mukonik asit",
      "cid:5356793"
     ],
     [
      "Ononitol, (+)-",
      "cid:164619"
     ],
     [
      "Penteritritol triakrilat",
      "cid:19042"
     ],
     [
      "Pentetilen glikol",
      "cid:62551"
     ],
     [
      "Pentoz",
      "cid:229"
     ],
     [
      "Piromelitik dianhidrid",
      "cid:6966"
     ],
     [
      "Poligliserin-3",
      "cid:92007"
     ],
     [
      "1,2,3-Propanetrikarboksilik asit",
      "cid:14925"
     ],
     [
      "1,2,3-Propanetrikarboksilik asit, 1,2-dihidroksi-",
      "cid:123908"
     ],
     [
      "(2R)-2,3-Dihidroksipropanoik asit",
      "cid:439194"
     ],
     [
      "Riboz",
      "cid:5779"
     ],
     [
      "D-(+)-Selobioz (CNP0226604.15)",
      "cid:10712"
     ],
     [
      "1,2-Sikloheksanedikarboksilik asit",
      "cid:15522"
     ],
     [
      "Skuarik asit",
      "cid:17913"
     ],
     [
      "Sterol",
      "cid:185698"
     ],
     [
      "Süksinilaseton",
      "cid:5312"
     ],
     [
      "Tartronik asit",
      "cid:45"
     ],
     [
      "Tea, ekst.",
      "cid:1287"
     ],
     [
      "Tetrametoksipropan",
      "cid:66019"
     ],
     [
      "Tetretilen glikol",
      "cid:8200"
     ],
     [
      "D-Treitol",
      "cid:169019"
     ],
     [
      "Trietilen glikol monometil eter",
      "cid:8178"
     ],
     [
      "2,3,4-Trihidroksibutanal",
      "cid:101561"
     ],
     [
      "Trimelitik anhidrit",
      "cid:11089"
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
    "title": "Azotlu doğal ürünler (alkaloit benzeri) (A–M)",
    "items": [
     [
      "Adenozin 3',5'-difosfat",
      "cid:159296"
     ],
     [
      "Akronizin",
      "cid:345512"
     ],
     [
      "Aktinonin",
      "cid:443600"
     ],
     [
      "Alanin",
      "cid:7311724"
     ],
     [
      "Alantoik asit",
      "cid:203"
     ],
     [
      "Albendazol oksit",
      "cid:83969"
     ],
     [
      "Alokriptopin",
      "cid:98570"
     ],
     [
      "Alstonin",
      "cid:441979"
     ],
     [
      "Alvespimisin",
      "cid:5288674"
     ],
     [
      "2-Aminobenzaldehid",
      "cid:68255"
     ],
     [
      "4-Aminobenzaldehid",
      "cid:11158"
     ],
     [
      "4-Aminobutanal",
      "cid:118"
     ],
     [
      "(2-Aminoetil)fosfonik asit",
      "cid:339"
     ],
     [
      "N-(2-Aminoetil)glizin",
      "cid:428913"
     ],
     [
      "Aminoetoksivinilglizin",
      "cid:6436272"
     ],
     [
      "2-Aminofenoksazin-3-on",
      "cid:72725"
     ],
     [
      "2-Aminopropanol",
      "cid:5126"
     ],
     [
      "2-Aminotiyofenol",
      "cid:8713"
     ],
     [
      "Arsiriarubin A",
      "cid:2399"
     ],
     [
      "P-asetamidobenzoik asit",
      "cid:19266"
     ],
     [
      "N-Asetil-L-lösin",
      "cid:70912"
     ],
     [
      "N-Asetil-L-tirozin",
      "cid:68310"
     ],
     [
      "N-Asetilglutamik asit",
      "cid:185"
     ],
     [
      "N-Asetilputresin",
      "cid:122356"
     ],
     [
      "N-Asetilserotonin",
      "cid:903"
     ],
     [
      "(+-)-Aspartik asit",
      "cid:424"
     ],
     [
      "Azaserin",
      "cid:460129"
     ],
     [
      "2-Azetidinekarboksilik asit, (S)-",
      "cid:16486"
     ],
     [
      "Benzil izosiyanat",
      "cid:76639"
     ],
     [
      "Benzoiltropein",
      "cid:10834"
     ],
     [
      "(+)-Berbamin",
      "cid:275182"
     ],
     [
      "4,4'-Bis(dimetilamino)benzofenon",
      "cid:7031"
     ],
     [
      "Bulbokapnin",
      "cid:12441"
     ],
     [
      "3-Butenenitril",
      "cid:8009"
     ],
     [
      "N-Bütilbenzenesülfonamit",
      "cid:19241"
     ],
     [
      "2'-Deoksiguanozin 5'-monofosfat",
      "cid:135398597"
     ],
     [
      "Deoksinojirimisin",
      "cid:29435"
     ],
     [
      "Deserpidin",
      "cid:8550"
     ],
     [
      "2,5-Diaminopentanoik asit",
      "cid:389"
     ],
     [
      "Dihidrofolik asit",
      "cid:135398604"
     ],
     [
      "5,6-Dihidroksiindol-2-karboksilik asit",
      "cid:119405"
     ],
     [
      "Dihidrolipoamit",
      "cid:663"
     ],
     [
      "Dihidromaltofilin",
      "cid:101934630"
     ],
     [
      "(+-)-Dihidroorotik asit",
      "cid:648"
     ],
     [
      "Dihidropiridines",
      "cid:407038"
     ],
     [
      "Dihidrotimin",
      "cid:93556"
     ],
     [
      "6-Dimetilaminopurin",
      "cid:3134"
     ],
     [
      "2,4-Dimetilanilin",
      "cid:7250"
     ],
     [
      "5,6-Dimetilbenzimidazol",
      "cid:675"
     ],
     [
      "(8β,10β)-6,8-Dimetilergolin",
      "cid:160462"
     ],
     [
      "Dinemisin A",
      "cid:10030135"
     ],
     [
      "Dipiritiyon",
      "cid:3109"
     ],
     [
      "DL-Glutamin",
      "cid:738"
     ],
     [
      "DL-Propargilglizin",
      "cid:95575"
     ],
     [
      "Dopa d-form",
      "cid:92222"
     ],
     [
      "Dopakrom",
      "cid:119399"
     ],
     [
      "(2E)-3-(4-Metilbenzenesülfonil)prop-2-enenitril",
      "cid:5353431"
     ],
     [
      "(-)-Ekgonin metil ester",
      "cid:104904"
     ],
     [
      "Elöterobin",
      "cid:6918335"
     ],
     [
      "Epotilon D",
      "cid:447865"
     ],
     [
      "Ergokornin",
      "cid:73453"
     ],
     [
      "Ergokriptin",
      "cid:134551"
     ],
     [
      "Ergokristin",
      "cid:31116"
     ],
     [
      "Fenilalanin",
      "cid:6925665"
     ],
     [
      "Fenilasetilglutamin",
      "cid:92258"
     ],
     [
      "2-Fenilglizin",
      "cid:3866"
     ],
     [
      "2-Fenilkinolin",
      "cid:71545"
     ],
     [
      "Formanilid",
      "cid:7671"
     ],
     [
      "N-Formil-DL-metiyonin",
      "cid:911"
     ],
     [
      "Fosmidomisin",
      "cid:572"
     ],
     [
      "Glikodeoksikolik asit",
      "cid:3035026"
     ],
     [
      "Glikokenodeoksikolik asit",
      "cid:12544"
     ],
     [
      "Gliotoksin",
      "cid:6223"
     ],
     [
      "Gliserofosfolipids, sefalins",
      "cid:5327011"
     ],
     [
      "γ-Guanidinobutirik asit",
      "cid:500"
     ],
     [
      "Haringtonin",
      "cid:276389"
     ],
     [
      "2-Heptil-3-hidroksi-4-kinolon",
      "cid:2763159"
     ],
     [
      "Herbimisin A",
      "cid:5311102"
     ],
     [
      "(-)-Hidrastin",
      "cid:197835"
     ],
     [
      "Hidroksiamfetamin",
      "cid:3651"
     ],
     [
      "Hidroksikamptotesin",
      "cid:97226"
     ],
     [
      "3-Hidroksipiridin",
      "cid:7971"
     ],
     [
      "Higromisin",
      "cid:6433481"
     ],
     [
      "Homoserin, (+-)-",
      "cid:779"
     ],
     [
      "Homoveratrilamin",
      "cid:8421"
     ],
     [
      "İbogain",
      "cid:197060"
     ],
     [
      "1H-İmidazol-5-asetik asit",
      "cid:96215"
     ],
     [
      "İndoksil sülfat",
      "cid:10258"
     ],
     [
      "İndol-3-asetaldehid",
      "cid:800"
     ],
     [
      "(+)-İntermedin",
      "cid:114843"
     ],
     [
      "İzokafein",
      "cid:1326"
     ],
     [
      "İzovaleronitril",
      "cid:12244"
     ],
     [
      "Jasplakinolid",
      "cid:9831636"
     ],
     [
      "K252a",
      "cid:3035817"
     ],
     [
      "Kelidonin",
      "cid:197810"
     ],
     [
      "Koproporfirinogen III",
      "cid:321"
     ],
     [
      "Koptizin",
      "cid:72322"
     ],
     [
      "Kotinin",
      "cid:854019"
     ],
     [
      "Ksantotrisin",
      "cid:66541"
     ],
     [
      "Kurasin A",
      "cid:5281967"
     ],
     [
      "Laktasistin",
      "cid:6610292"
     ],
     [
      "Latrunkulin A",
      "cid:445420"
     ],
     [
      "Laudanozin",
      "cid:73397"
     ],
     [
      "Likorin",
      "cid:72378"
     ],
     [
      "Liriyodenin",
      "cid:10144"
     ],
     [
      "Lotaustralin",
      "cid:441467"
     ],
     [
      "Lumazin",
      "cid:10250"
     ],
     [
      "Lumiflavin",
      "cid:66184"
     ],
     [
      "(+)-Lupanin",
      "cid:91471"
     ],
     [
      "Maitansin",
      "cid:5281828"
     ],
     [
      "Melanostatin",
      "cid:92910"
     ],
     [
      "5-MeO-DMT",
      "cid:1832"
     ],
     [
      "Metaksalon",
      "cid:15459"
     ]
    ]
   },
   {
    "title": "Azotlu doğal ürünler (alkaloit benzeri) (M–V)",
    "items": [
     [
      "1-Metil-2-nitro-3-((tetrahidrofuran-3-il)metil)guanidin",
      "cid:135418283"
     ],
     [
      "N-Metil-L-triptofan",
      "cid:160511"
     ],
     [
      "β-(N-metilamino)-L-Alanin",
      "cid:105089"
     ],
     [
      "2-(Metilamino)etanol",
      "cid:8016"
     ],
     [
      "(Metilazanyumil)asetat",
      "cid:7311726"
     ],
     [
      "2-Metilbenzonitril",
      "cid:10721"
     ],
     [
      "2-Metilbenzotiyazol",
      "cid:8446"
     ],
     [
      "Metilefedrin",
      "cid:64782"
     ],
     [
      "L-Metilfolat",
      "cid:135398561"
     ],
     [
      "1-Metilguanozin",
      "cid:96373"
     ],
     [
      "1-Metilhistamin",
      "cid:3614"
     ],
     [
      "Metilkarbamik asit",
      "cid:30536"
     ],
     [
      "4-Metilkinolin",
      "cid:10285"
     ],
     [
      "7-Metilksantin",
      "cid:68374"
     ],
     [
      "4-Metilmorfolin",
      "cid:7972"
     ],
     [
      "1-Metilnikotinamit",
      "cid:457"
     ],
     [
      "1-Metilpsöduridin",
      "cid:99543"
     ],
     [
      "N-Metiltaurin",
      "cid:7882"
     ],
     [
      "1-Metiltriptofan",
      "cid:98112"
     ],
     [
      "1-Metilurasil",
      "cid:12009"
     ],
     [
      "Metimisin",
      "cid:5282034"
     ],
     [
      "(+-)-P-metoksiamfetamin",
      "cid:31721"
     ],
     [
      "Monokrotalin",
      "cid:9415"
     ],
     [
      "(-)-Morfin 3-glukuronid",
      "cid:5484731"
     ],
     [
      "Mosetinostat",
      "cid:9865515"
     ],
     [
      "Musk keton",
      "cid:6669"
     ],
     [
      "Nalfa-tosil-L-fenilalanin klorometil keton",
      "cid:439647"
     ],
     [
      "Narbomisin",
      "cid:5282036"
     ],
     [
      "Neamin",
      "cid:72392"
     ],
     [
      "Nebularin",
      "cid:68368"
     ],
     [
      "Neokarzinostatin",
      "cid:57125363"
     ],
     [
      "Netropsin",
      "cid:4461"
     ],
     [
      "Nigrifaktin",
      "cid:5281688"
     ],
     [
      "4-Nitrokatekol",
      "cid:3505109"
     ],
     [
      "N-Nitrosodietanolamin",
      "cid:14223"
     ],
     [
      "(-)-Norpsödoefedrin",
      "cid:162265"
     ],
     [
      "Nukleosidin",
      "cid:72299"
     ],
     [
      "(-)-Nusiferin",
      "cid:10146"
     ],
     [
      "Okratoksin B",
      "cid:20966"
     ],
     [
      "Oksamit",
      "cid:10113"
     ],
     [
      "Oktopin",
      "cid:108172"
     ],
     [
      "Oripavin",
      "cid:5462306"
     ],
     [
      "Orotidin",
      "cid:92751"
     ],
     [
      "Orotidin 5'-monofosfat",
      "cid:160617"
     ],
     [
      "Paksilin",
      "cid:105008"
     ],
     [
      "Palmatin",
      "cid:19009"
     ],
     [
      "(+)-Pankratistatin",
      "cid:441597"
     ],
     [
      "Pirazofurin",
      "cid:135413551"
     ],
     [
      "Platensimisin",
      "cid:6857724"
     ],
     [
      "Propilheksedrin",
      "cid:7558"
     ],
     [
      "Protopin",
      "cid:4970"
     ],
     [
      "Protoporfirinogen IX",
      "cid:121893"
     ],
     [
      "Prunasin",
      "cid:119033"
     ],
     [
      "(-)-Psödoefedrin",
      "cid:62946"
     ],
     [
      "Rauvolsin",
      "cid:643606"
     ],
     [
      "Rebekamisin",
      "cid:73110"
     ],
     [
      "Resinamin",
      "cid:5280954"
     ],
     [
      "Retrorsin",
      "cid:5281743"
     ],
     [
      "Ribostamisin",
      "cid:33042"
     ],
     [
      "Risinin",
      "cid:10666"
     ],
     [
      "Rizoksin",
      "cid:6437358"
     ],
     [
      "Rokuefortin",
      "cid:21608802"
     ],
     [
      "Röterisiklin",
      "cid:54684555"
     ],
     [
      "Rutekarpin",
      "cid:65752"
     ],
     [
      "(2S)-2-Amonio-4-(metilsülfanil)bütanoat",
      "cid:6992087"
     ],
     [
      "(4S)-4-Amino-5-oksopentanoik asit",
      "cid:129297"
     ],
     [
      "Sakaropin",
      "cid:160556"
     ],
     [
      "(-)-Salinosporamit A",
      "cid:11347535"
     ],
     [
      "Sangivamisin",
      "cid:14978"
     ],
     [
      "Sefalosporin C",
      "cid:65536"
     ],
     [
      "Sefarantin",
      "cid:10206"
     ],
     [
      "Semaksanib",
      "cid:5329098"
     ],
     [
      "Senesionin",
      "cid:5280906"
     ],
     [
      "Serin",
      "cid:6857581"
     ],
     [
      "Serpentin",
      "cid:73073"
     ],
     [
      "Siklobutilamin",
      "cid:75645"
     ],
     [
      "Siklopamin",
      "cid:442972"
     ],
     [
      "Silindrospermopsin",
      "cid:42628600"
     ],
     [
      "Sinefungin",
      "cid:65482"
     ],
     [
      "Sinkonidin",
      "cid:101744"
     ],
     [
      "L-Sisteinesülfinik asit",
      "cid:1549098"
     ],
     [
      "L-Sisteinesülfonik asit",
      "cid:115015"
     ],
     [
      "Sitokalasin D",
      "cid:5458428"
     ],
     [
      "Sitokalasin E",
      "cid:5458385"
     ],
     [
      "3-Siyano-L-alanin",
      "cid:439742"
     ],
     [
      "Skembl30241217",
      "cid:139583572"
     ],
     [
      "Skimianin",
      "cid:6760"
     ],
     [
      "Solanidin",
      "cid:65727"
     ],
     [
      "Sparsomisin",
      "cid:9543443"
     ],
     [
      "6-Sülfatoksimelatonin",
      "cid:65096"
     ],
     [
      "Tabersonin",
      "cid:20485"
     ],
     [
      "Taurolitokolik asit",
      "cid:439763"
     ],
     [
      "Tenuazonik asit",
      "cid:54683011"
     ],
     [
      "(-)-Tetrahidropalmatin",
      "cid:72301"
     ],
     [
      "2,2,6,6-Tetrametil-4-piperidon",
      "cid:13220"
     ],
     [
      "Timidin 5'-(trihidrogen difosfat)",
      "cid:164628"
     ],
     [
      "D-Tirozin",
      "cid:71098"
     ],
     [
      "Tirozin",
      "cid:6942100"
     ],
     [
      "(+)-Tiyenamisin",
      "cid:441128"
     ],
     [
      "Tiyosiyanik asit",
      "cid:781"
     ],
     [
      "4-Tiyuridin",
      "cid:3032615"
     ],
     [
      "Toiokamisin",
      "cid:11824"
     ],
     [
      "Tomatidin",
      "cid:65576"
     ],
     [
      "Tribenzilamin",
      "cid:24321"
     ],
     [
      "Tridekanamin",
      "cid:40761"
     ],
     [
      "Triptofan",
      "cid:6923516"
     ],
     [
      "Udp-glukuronik asit",
      "cid:17473"
     ],
     [
      "Uridin-difosfat-N-asetilglukosamin",
      "cid:445675"
     ],
     [
      "3-Vinilpiridin",
      "cid:14272"
     ],
     [
      "Violasein",
      "cid:11053"
     ],
     [
      "Viomisin",
      "cid:135398671"
     ],
     [
      "Virginiamisin M1",
      "cid:5459319"
     ]
    ]
   },
   {
    "title": "Diğer doğal ürünler (A–İ)",
    "items": [
     [
      "Akasetin",
      "cid:5280442"
     ],
     [
      "Aldehido-L-iduronik asit",
      "cid:6857367"
     ],
     [
      "Alilbenzen",
      "cid:9309"
     ],
     [
      "Alopregnanolon",
      "cid:92786"
     ],
     [
      "(-)-Ambroksid",
      "cid:10857465"
     ],
     [
      "Androsta-1,4-dien-3,17-dion",
      "cid:13472"
     ],
     [
      "5 α-Androstan-3 α,17 β-diol",
      "cid:15818"
     ],
     [
      "4-Androstenediol",
      "cid:136297"
     ],
     [
      "3,6-Anhidrogalaktoz",
      "cid:16069996"
     ],
     [
      "(+)-Bakukiol",
      "cid:5468522"
     ],
     [
      "1,2,4-Benzenetriol",
      "cid:10787"
     ],
     [
      "Bergamotin",
      "cid:5471349"
     ],
     [
      "Betametason dipropionat",
      "cid:21800"
     ],
     [
      "Brasikasterol",
      "cid:5281327"
     ],
     [
      "1-Bromo-2-kloroetan",
      "cid:7849"
     ],
     [
      "P-bromoasetofenon",
      "cid:7466"
     ],
     [
      "Bromoaseton",
      "cid:11715"
     ],
     [
      "Bromodiiyodometan",
      "cid:68408"
     ],
     [
      "Bromoeten",
      "cid:11641"
     ],
     [
      "1-Bromopentan",
      "cid:8057"
     ],
     [
      "1-Bromopropan",
      "cid:7840"
     ],
     [
      "Bufalin",
      "cid:9547215"
     ],
     [
      "N-butoksi-2-propanol",
      "cid:21210"
     ],
     [
      "Bütanediol",
      "cid:165788"
     ],
     [
      "2-Bütil-1-oktanol",
      "cid:19800"
     ],
     [
      "6-tert-Bütil-m-kresol",
      "cid:6937"
     ],
     [
      "2-Bütilen oksit",
      "cid:18632"
     ],
     [
      "Dafnetin",
      "cid:5280569"
     ],
     [
      "1-Deoksi-D-ksiluloz 5-fosfat",
      "cid:443201"
     ],
     [
      "6-Deoksiglukoz",
      "cid:93579"
     ],
     [
      "Dibenzil sülfür",
      "cid:10867"
     ],
     [
      "Dibenzo(a,l)piren",
      "cid:9119"
     ],
     [
      "Dibromoasetik asit",
      "cid:12433"
     ],
     [
      "Dibromometan",
      "cid:3024"
     ],
     [
      "Dietil klorofosfat",
      "cid:13139"
     ],
     [
      "Difenilasetik asit",
      "cid:8333"
     ],
     [
      "Difosfogliserik asit",
      "cid:61"
     ],
     [
      "3,4-Dihidro-2H-piran",
      "cid:8080"
     ],
     [
      "2,3-Dihidrofuran",
      "cid:70934"
     ],
     [
      "2,5-Dihidrofuran",
      "cid:15570"
     ],
     [
      "Dihidrokafeik asit",
      "cid:348154"
     ],
     [
      "2,4-Dihidroksibenzaldehid",
      "cid:7213"
     ],
     [
      "4,4'-Dihidroksibenzofenon",
      "cid:69150"
     ],
     [
      "2,6-Dihidroksibenzoik asit",
      "cid:9338"
     ],
     [
      "4,4'-Dihidroksibifenil",
      "cid:7112"
     ],
     [
      "(3,4-Dihidroksifenil)asetaldehid",
      "cid:119219"
     ],
     [
      "(+-)-3,4-Dihidroksimandelik asit",
      "cid:85782"
     ],
     [
      "2,5-Dihidroksitereftalik asit",
      "cid:69131"
     ],
     [
      "5α-Dihidroprogesteron",
      "cid:92810"
     ],
     [
      "Dimetil glutarat",
      "cid:14242"
     ],
     [
      "Dimetil peroksit",
      "cid:136492"
     ],
     [
      "Dimetil sebakat",
      "cid:7829"
     ],
     [
      "Dimetilmaleik anhidrit",
      "cid:13010"
     ],
     [
      "2,6-Dimetilnaftalen",
      "cid:11387"
     ],
     [
      "2,2-Dimetilpentan",
      "cid:11542"
     ],
     [
      "3,3-Dimetilpentan",
      "cid:11229"
     ],
     [
      "2,6-Dimetoksi-1,4-benzokinon",
      "cid:68262"
     ],
     [
      "2,2-Dimetoksi-2-fenilasetofenon",
      "cid:90571"
     ],
     [
      "Dimetoksietil ftalat",
      "cid:8344"
     ],
     [
      "3,4-Dimetoksitoluen",
      "cid:68126"
     ],
     [
      "Diosgenin",
      "cid:99474"
     ],
     [
      "Dipentil ftalat",
      "cid:8561"
     ],
     [
      "Dipropil ftalat",
      "cid:8559"
     ],
     [
      "1,2-Ditiyol",
      "cid:525331"
     ],
     [
      "1,2-Ditiyolan",
      "cid:79045"
     ],
     [
      "Divarikatik asit",
      "cid:371610"
     ],
     [
      "Dodekametilsikloheksasiloksan",
      "cid:10911"
     ],
     [
      "(3E)-3-Okten",
      "cid:638228"
     ],
     [
      "Ekilenin",
      "cid:444865"
     ],
     [
      "β-Eleostearik asit",
      "cid:5282820"
     ],
     [
      "Embelin",
      "cid:3218"
     ],
     [
      "Ergostan",
      "cid:6857535"
     ],
     [
      "Etanedioik asit, dimetil ester",
      "cid:11120"
     ],
     [
      "Eter, izobutil metil",
      "cid:12250"
     ],
     [
      "Etil 3-fenilprop-2-enoat",
      "cid:7649"
     ],
     [
      "Etil iyodür",
      "cid:6340"
     ],
     [
      "1-Etil-4-metilbenzen",
      "cid:12160"
     ],
     [
      "2-Etilantrakinon",
      "cid:6772"
     ],
     [
      "Etilsikloheksan",
      "cid:15504"
     ],
     [
      "Etoksiasetik asit",
      "cid:12301"
     ],
     [
      "9-Fenantrol",
      "cid:10229"
     ],
     [
      "1-Fenil-1,2-etanediol",
      "cid:7149"
     ],
     [
      "(+-)-3-Fenilaktik asit",
      "cid:3848"
     ],
     [
      "Fision",
      "cid:10639"
     ],
     [
      "Fosfoglikolik asit",
      "cid:529"
     ],
     [
      "Ftalaldehidik asit",
      "cid:8406"
     ],
     [
      "Gastrodin",
      "cid:115067"
     ],
     [
      "Genkvanin",
      "cid:5281617"
     ],
     [
      "Geosmin",
      "cid:29746"
     ],
     [
      "Gitoksigenin",
      "cid:348482"
     ],
     [
      "Glikol monobutil eter asetat",
      "cid:8160"
     ],
     [
      "Gliserik asit",
      "cid:752"
     ],
     [
      "L-α-Gliserofosfat",
      "cid:439276"
     ],
     [
      "L-Guluronik asit",
      "cid:6857369"
     ],
     [
      "(+)-Hekogenin",
      "cid:91453"
     ],
     [
      "Heks-2-en",
      "cid:19966"
     ],
     [
      "trans,trans-2,4-Heksadien",
      "cid:638071"
     ],
     [
      "Heksametilsiklotrisiloksan",
      "cid:10914"
     ],
     [
      "Heksilen glikol",
      "cid:7870"
     ],
     [
      "Helisin",
      "cid:101799"
     ],
     [
      "Hepten",
      "cid:11610"
     ],
     [
      "2-Hepten",
      "cid:11611"
     ],
     [
      "Hidrogenated kardanol",
      "cid:68146"
     ],
     [
      "7α-Hidroksi-4-kolesten-3-on",
      "cid:123743"
     ],
     [
      "2-Hidroksiakrilik asit",
      "cid:37873"
     ],
     [
      "2-Hidroksibutirik asit",
      "cid:11266"
     ],
     [
      "4-Hidroksiestradiol",
      "cid:5282360"
     ],
     [
      "2-Hidroksiestron",
      "cid:440623"
     ],
     [
      "16α-Hidroksiestron",
      "cid:115116"
     ],
     [
      "(+-)-3-(4-Hidroksifenil)laktik asit",
      "cid:9378"
     ],
     [
      "4-Hidroksifenilasetaldehid",
      "cid:440113"
     ],
     [
      "3'-Hidroksifenilasetik asit",
      "cid:12122"
     ],
     [
      "3-Hidroksiglutarik asit",
      "cid:181976"
     ],
     [
      "16-Hidroksiheksadekanoik asit",
      "cid:10466"
     ],
     [
      "3-Hidroksiizobutirik asit",
      "cid:87"
     ],
     [
      "(+-)-2-Hidroksiizovalerik asit",
      "cid:99823"
     ],
     [
      "Hidroksikinon",
      "cid:151011"
     ],
     [
      "7α-Hidroksikolesterol",
      "cid:107722"
     ],
     [
      "3-Hidroksioktanoik asit",
      "cid:26613"
     ],
     [
      "17-Hidroksipregnenolon",
      "cid:91451"
     ],
     [
      "4'-Hidroksipropiofenon",
      "cid:6271"
     ],
     [
      "2-Hidroksitereftalik asit",
      "cid:97257"
     ],
     [
      "Hispidulin",
      "cid:5281628"
     ],
     [
      "D-İditol",
      "cid:90540"
     ],
     [
      "İtakonik anhidrit",
      "cid:75110"
     ],
     [
      "1-İyodopentan",
      "cid:12335"
     ],
     [
      "1-İyodopropan",
      "cid:33643"
     ],
     [
      "İzobenzofuran",
      "cid:11378474"
     ],
     [
      "İzoimperatorin",
      "cid:68081"
     ],
     [
      "İzopimpinelin",
      "cid:68079"
     ],
     [
      "2-İzopropilmalik asit",
      "cid:77"
     ],
     [
      "İzopropilsikloheksan",
      "cid:12763"
     ],
     [
      "İzovanilik asit",
      "cid:12575"
     ]
    ]
   },
   {
    "title": "Diğer doğal ürünler (İ–V)",
    "items": [
     [
      "İzovanilin",
      "cid:12127"
     ],
     [
      "Kampestanol",
      "cid:119394"
     ],
     [
      "Kanabidiolik asit",
      "cid:160570"
     ],
     [
      "Kanabigerol",
      "cid:5315659"
     ],
     [
      "Karbon tetrabromür",
      "cid:11205"
     ],
     [
      "Kempferid",
      "cid:5281666"
     ],
     [
      "Klorohidrokinon",
      "cid:301"
     ],
     [
      "(-)-Kolesteril asetat",
      "cid:2723897"
     ],
     [
      "(-)-Kombretastatin",
      "cid:9895264"
     ],
     [
      "Ksantidrol",
      "cid:72861"
     ],
     [
      "Ksiluloz",
      "cid:22253"
     ],
     [
      "3-Kumarik asit, (E)-",
      "cid:637541"
     ],
     [
      "Leptomisin B",
      "cid:6917907"
     ],
     [
      "Ligustilid",
      "cid:5319022"
     ],
     [
      "Likeksanton",
      "cid:5358904"
     ],
     [
      "Lilial",
      "cid:228987"
     ],
     [
      "Linoleil alkol",
      "cid:5365682"
     ],
     [
      "Lupulon",
      "cid:68051"
     ],
     [
      "(+)-Marmesin",
      "cid:334704"
     ],
     [
      "L-Mentil asetat",
      "cid:220674"
     ],
     [
      "Metil D-glukozit",
      "cid:3036743"
     ],
     [
      "2-Metil-1-pentanol",
      "cid:7745"
     ],
     [
      "2-Metil-1-penten",
      "cid:12986"
     ],
     [
      "2-Metil-2-büten",
      "cid:10553"
     ],
     [
      "2-Metilbenzil alkol",
      "cid:6994"
     ],
     [
      "2-Metildekan",
      "cid:23415"
     ],
     [
      "α-Metilen bütirolakton",
      "cid:68352"
     ],
     [
      "Metilenesikloheksan",
      "cid:14502"
     ],
     [
      "9-Metilfluoren",
      "cid:17299"
     ],
     [
      "3-Metilfuran",
      "cid:13587"
     ],
     [
      "4-Metilheptan",
      "cid:11512"
     ],
     [
      "Metilhidrokinon",
      "cid:7253"
     ],
     [
      "2-Metilizoborneol",
      "cid:11062802"
     ],
     [
      "3-Metilkatekol",
      "cid:340"
     ],
     [
      "2-Metilnaftalen",
      "cid:7055"
     ],
     [
      "2-Metilpentadekan",
      "cid:15267"
     ],
     [
      "14-Metilpentadekanoik asit",
      "cid:36247"
     ],
     [
      "2-Metilresorsinol",
      "cid:11843"
     ],
     [
      "6-Metilsalisilik asit",
      "cid:11279"
     ],
     [
      "4-Metilsikloheksanol",
      "cid:11524"
     ],
     [
      "1-Metilsikloheksen",
      "cid:11574"
     ],
     [
      "2-Metilstiren",
      "cid:11904"
     ],
     [
      "Metilsuksinik asit",
      "cid:10349"
     ],
     [
      "2-Metoksibenzen-1,4-diol",
      "cid:69988"
     ],
     [
      "4-Metoksifenilasetik asit",
      "cid:7690"
     ],
     [
      "Metoksipropan",
      "cid:11182"
     ],
     [
      "5-Metoksisalisilik asit",
      "cid:75787"
     ],
     [
      "3-Metoksitoluen",
      "cid:7530"
     ],
     [
      "Metribolon",
      "cid:261000"
     ],
     [
      "Moniliformin",
      "cid:40452"
     ],
     [
      "Monometil fumarat",
      "cid:5369209"
     ],
     [
      "Monometil süksinat",
      "cid:77487"
     ],
     [
      "1-Naftoik asit",
      "cid:6847"
     ],
     [
      "Nepetin",
      "cid:5317284"
     ],
     [
      "2-Oksoadipik asit",
      "cid:71"
     ],
     [
      "4-Oksoniobenzoat",
      "cid:3702506"
     ],
     [
      "2-Oksovalerik asit",
      "cid:74563"
     ],
     [
      "1-Oktadesen",
      "cid:8217"
     ],
     [
      "Oktil β-D-glukopiranozit",
      "cid:62852"
     ],
     [
      "Oroksilin A",
      "cid:5320315"
     ],
     [
      "Orselinik asit",
      "cid:68072"
     ],
     [
      "Orsinol",
      "cid:10436"
     ],
     [
      "Ortosilisik asit",
      "cid:14942"
     ],
     [
      "Öpatilin",
      "cid:5273755"
     ],
     [
      "Pakimik asit",
      "cid:5484385"
     ],
     [
      "Palmitelaidik asit",
      "cid:5282745"
     ],
     [
      "Pent-2-en",
      "cid:12585"
     ],
     [
      "2,2,4,6,6-Pentametilheptan",
      "cid:26058"
     ],
     [
      "cis-2-PENTENE",
      "cid:5326160"
     ],
     [
      "4-Pentilfenol",
      "cid:26975"
     ],
     [
      "Petroselinik asit",
      "cid:5281125"
     ],
     [
      "Pinakol",
      "cid:6425"
     ],
     [
      "4H-Piran-4-on",
      "cid:7968"
     ],
     [
      "Piretrin I",
      "cid:5281045"
     ],
     [
      "Pivaloil klorür",
      "cid:62493"
     ],
     [
      "Pregnenolon sülfat",
      "cid:105074"
     ],
     [
      "Pristanik asit",
      "cid:123929"
     ],
     [
      "Propan, 2-etoksi-",
      "cid:12256"
     ],
     [
      "Propilsikloheksan",
      "cid:15505"
     ],
     [
      "Protoanemonin",
      "cid:66948"
     ],
     [
      "Prunetin",
      "cid:5281804"
     ],
     [
      "Punisik asit",
      "cid:5281126"
     ],
     [
      "Purpurogalin",
      "cid:135403797"
     ],
     [
      "Radisikol",
      "cid:6323491"
     ],
     [
      "Ramnetin",
      "cid:5281691"
     ],
     [
      "Resibufogenin",
      "cid:6917974"
     ],
     [
      "Resorsinol diglisidil eter",
      "cid:7586"
     ],
     [
      "Ribuloz",
      "cid:619"
     ],
     [
      "Salidrozit",
      "cid:159278"
     ],
     [
      "Santin",
      "cid:5281695"
     ],
     [
      "Siklobütanol",
      "cid:76218"
     ],
     [
      "1,4-Sikloheksanedimetanol",
      "cid:7735"
     ],
     [
      "Sikloheksilbenzen",
      "cid:13229"
     ],
     [
      "1,3-Sikloheptadien",
      "cid:19969"
     ],
     [
      "Sikloheptanon",
      "cid:10400"
     ],
     [
      "1,3-Siklooktadien",
      "cid:299882"
     ],
     [
      "Siklooktanon",
      "cid:10403"
     ],
     [
      "Siklookten",
      "cid:638079"
     ],
     [
      "Siklookten",
      "cid:13609"
     ],
     [
      "cis-Sinamik asit",
      "cid:5372954"
     ],
     [
      "Sinobufagin",
      "cid:11969542"
     ],
     [
      "Sirsimaritin",
      "cid:188323"
     ],
     [
      "Sitostanol",
      "cid:241572"
     ],
     [
      "α-Spinasterol",
      "cid:5281331"
     ],
     [
      "Streptol, (+)-",
      "cid:5288564"
     ],
     [
      "Strofantidin",
      "cid:6185"
     ],
     [
      "Şikonin",
      "cid:479503"
     ],
     [
      "Tamariksetin",
      "cid:5281699"
     ],
     [
      "2,2':5',2''-Tertiyofen",
      "cid:65067"
     ],
     [
      "2,2,5,5-Tetrametiltetrahidrofuran",
      "cid:27010"
     ],
     [
      "1-Tiya-2,4,6,8-siklononatetren",
      "cid:13287583"
     ],
     [
      "Tiyobenzoik asit",
      "cid:7414"
     ],
     [
      "δ-Tokotrienol",
      "cid:5282350"
     ],
     [
      "Trigliserid",
      "cid:5460048"
     ],
     [
      "2',4',6'-Trihidroksiasetofenon",
      "cid:68073"
     ],
     [
      "2,3,4-Trihidroksibenzoik asit",
      "cid:11874"
     ],
     [
      "2,4,6-Trikloroanizol",
      "cid:6884"
     ],
     [
      "Trikoderonin",
      "cid:20806"
     ],
     [
      "Trisin",
      "cid:5281702"
     ],
     [
      "Tropon",
      "cid:10881"
     ],
     [
      "Urolitin A",
      "cid:5488186"
     ],
     [
      "Valerofenon",
      "cid:66093"
     ],
     [
      "O-vanilin",
      "cid:8991"
     ],
     [
      "Vedelolakton",
      "cid:5281813"
     ],
     [
      "Veratrik asit",
      "cid:7121"
     ],
     [
      "Veratril alkol",
      "cid:7118"
     ],
     [
      "Vernolik asit, cis-(+)-",
      "cid:6449780"
     ],
     [
      "Vinil heksanoat",
      "cid:76451"
     ],
     [
      "Vinilen karbonat",
      "cid:13385"
     ],
     [
      "1-Vinilnaftalen",
      "cid:70004"
     ],
     [
      "Vitaferin A",
      "cid:265237"
     ],
     [
      "Vogonin",
      "cid:5281703"
     ]
    ]
   },
   {
    "title": "Glikozitler ve çok oksijenli bileşikler",
    "items": [
     [
      "Arktiin",
      "cid:100528"
     ],
     [
      "Atranorin",
      "cid:68066"
     ],
     [
      "Avikularin",
      "cid:5490064"
     ],
     [
      "Bakatin iii",
      "cid:65366"
     ],
     [
      "Bergenin",
      "cid:66065"
     ],
     [
      "Bilobalid",
      "cid:73581"
     ],
     [
      "10-Deasetilbakatin III",
      "cid:154272"
     ],
     [
      "(+)-Dihidromirisetin",
      "cid:161557"
     ],
     [
      "Eriositrin",
      "cid:83489"
     ],
     [
      "Filipin",
      "cid:6433194"
     ],
     [
      "Gambogik asit",
      "cid:9852185"
     ],
     [
      "Genipozit",
      "cid:107848"
     ],
     [
      "Genistin",
      "cid:5281377"
     ],
     [
      "Gentiopikrozit",
      "cid:88708"
     ],
     [
      "Ginsenozit r2",
      "cid:119307"
     ],
     [
      "2-O-β-D-Glukopiranosil-α-D-glukopiranoz",
      "cid:88719"
     ],
     [
      "Gosipetin",
      "cid:5280647"
     ],
     [
      "Harpagozit",
      "cid:5281542"
     ],
     [
      "İzoorientin",
      "cid:114776"
     ],
     [
      "İzoviteksin",
      "cid:162350"
     ],
     [
      "Kartrösin",
      "cid:5281394"
     ],
     [
      "Kastisin",
      "cid:5315263"
     ],
     [
      "Katalpol",
      "cid:91520"
     ],
     [
      "Kempferol-3-O-rutinozit",
      "cid:5318767"
     ],
     [
      "1-Kestoz",
      "cid:440080"
     ],
     [
      "Koniferin",
      "cid:5280372"
     ],
     [
      "Konvalatoksin",
      "cid:441852"
     ],
     [
      "Korilagin",
      "cid:73568"
     ],
     [
      "Kuersetagetin",
      "cid:5281680"
     ],
     [
      "Likiritin",
      "cid:503737"
     ],
     [
      "Limonin",
      "cid:179651"
     ],
     [
      "Loganik asit",
      "cid:89640"
     ],
     [
      "(-)-Loganin",
      "cid:87691"
     ],
     [
      "Narirutin",
      "cid:442431"
     ],
     [
      "Neohesperidin",
      "cid:442439"
     ],
     [
      "Ononin",
      "cid:442813"
     ],
     [
      "Orientin",
      "cid:5281675"
     ],
     [
      "Panoz",
      "cid:94448"
     ],
     [
      "Patuletin",
      "cid:5281678"
     ],
     [
      "Pikropodofilin",
      "cid:72435"
     ],
     [
      "Prosiyanidin B1",
      "cid:11250133"
     ],
     [
      "Psoromik asit",
      "cid:23725"
     ],
     [
      "Rotlerin",
      "cid:5281847"
     ],
     [
      "Salvinorin A",
      "cid:128563"
     ],
     [
      "Sekoizolarisiresinol diglukozit",
      "cid:9917980"
     ],
     [
      "Siringin",
      "cid:5316860"
     ],
     [
      "Skutelarin",
      "cid:185617"
     ],
     [
      "Tilirozit",
      "cid:5320686"
     ]
    ]
   },
   {
    "title": "Terpenoit benzeri bileşikler",
    "items": [
     [
      "Abietan",
      "cid:6857485"
     ],
     [
      "1-Adamantanol",
      "cid:64152"
     ],
     [
      "(+)-Alantolakton",
      "cid:72724"
     ],
     [
      "Askaridol",
      "cid:10545"
     ],
     [
      "Bütil fenil eter",
      "cid:14311"
     ],
     [
      "2-tert-Bütilfenol",
      "cid:6923"
     ],
     [
      "(-)-Bütin",
      "cid:92775"
     ],
     [
      "11-Dehidro-tksb2",
      "cid:5280891"
     ],
     [
      "1,9-Dekadien",
      "cid:15439"
     ],
     [
      "1,10-Dekanediol",
      "cid:37153"
     ],
     [
      "Deken",
      "cid:13381"
     ],
     [
      "2,4-Diasetilfloroglusinol",
      "cid:16547"
     ],
     [
      "1,3-Dietilbenzen",
      "cid:8864"
     ],
     [
      "Diheksil ftalat",
      "cid:6786"
     ],
     [
      "Dihidrokempferol",
      "cid:122850"
     ],
     [
      "6,7-Dihidroksi-2-(4-hidroksifenil)kromen-4-on",
      "cid:10355753"
     ],
     [
      "1,5-Dihidroksinaftalen",
      "cid:6749"
     ],
     [
      "2,6-Dihidroksinaftalen",
      "cid:93552"
     ],
     [
      "1,3-Dihidroksinaftalen",
      "cid:8601"
     ],
     [
      "Dihomo-γ-linolenik asit",
      "cid:5280581"
     ],
     [
      "(+)-Epikatekin",
      "cid:182232"
     ],
     [
      "4-Etilstiren",
      "cid:18940"
     ],
     [
      "(-)-Faseolin",
      "cid:91572"
     ],
     [
      "2-(Fenilmetilen)oktanal",
      "cid:7585"
     ],
     [
      "Fitan",
      "cid:12523"
     ],
     [
      "3,4-Flavandiol",
      "cid:5318979"
     ],
     [
      "Forbol",
      "cid:442070"
     ],
     [
      "Fraksetin",
      "cid:5273569"
     ],
     [
      "Friedelin",
      "cid:91472"
     ],
     [
      "Guaiol",
      "cid:227829"
     ],
     [
      "(-)-α-Gurjunen",
      "cid:15560276"
     ],
     [
      "Hederagenin",
      "cid:73299"
     ],
     [
      "Helenalin",
      "cid:23205"
     ],
     [
      "3-Hidroksidekanoik asit",
      "cid:26612"
     ],
     [
      "6-Hidroksiflavon",
      "cid:72279"
     ],
     [
      "2α-Hidroksifriedelan-3-on",
      "cid:21596125"
     ],
     [
      "İkosa-5,8,11,14-tetrenoik asit",
      "cid:5312542"
     ],
     [
      "İpsdienol",
      "cid:92301"
     ],
     [
      "İzobutilbenzen",
      "cid:10870"
     ],
     [
      "İzopimarik asit",
      "cid:442048"
     ],
     [
      "α-Kadinol",
      "cid:10398656"
     ],
     [
      "Karan",
      "cid:79043"
     ],
     [
      "(-)-Katekol",
      "cid:73160"
     ],
     [
      "Kavibetol",
      "cid:596375"
     ],
     [
      "Kumestan",
      "cid:638309"
     ],
     [
      "Kurkumen",
      "cid:92139"
     ],
     [
      "(+)-Larisiresinol",
      "cid:332427"
     ],
     [
      "Levopimarik asit",
      "cid:221062"
     ],
     [
      "Likiritigenin",
      "cid:114829"
     ],
     [
      "Longifolen",
      "cid:1796220"
     ],
     [
      "Lökotrien A4",
      "cid:5280383"
     ],
     [
      "Metil kafeat",
      "cid:689075"
     ],
     [
      "2-Metilantrakinon",
      "cid:6773"
     ],
     [
      "2-Metilnonan",
      "cid:13379"
     ],
     [
      "α-Mirsen",
      "cid:519324"
     ],
     [
      "Monobenzil ftalat",
      "cid:31736"
     ],
     [
      "1,4-Naftalenediol",
      "cid:11305"
     ],
     [
      "Naftazarin",
      "cid:10141"
     ],
     [
      "Nivalenol",
      "cid:5284433"
     ],
     [
      "Oleanan",
      "cid:9548717"
     ],
     [
      "Pentadekanal",
      "cid:17697"
     ],
     [
      "Pikrotoksinin",
      "cid:442292"
     ],
     [
      "(+)-Pinoresinol",
      "cid:73399"
     ],
     [
      "2-Propenoik asit, 3-fenil-, metil ester",
      "cid:7644"
     ],
     [
      "Propil salisilat",
      "cid:69092"
     ],
     [
      "Prostaglandin H2",
      "cid:445049"
     ],
     [
      "Pulegol",
      "cid:92793"
     ],
     [
      "20(R)-Protopanaksatriol",
      "cid:9847853"
     ],
     [
      "Sesamolin",
      "cid:101746"
     ],
     [
      "Sinensetin",
      "cid:145659"
     ],
     [
      "Skutelarein",
      "cid:5281697"
     ],
     [
      "Taraksasterol",
      "cid:115250"
     ],
     [
      "Tarakserol",
      "cid:92097"
     ],
     [
      "Tetradesilbenzen",
      "cid:15086"
     ],
     [
      "3,7,11-Trimetildodeka-1,6,10-trien-3-ol",
      "cid:8888"
     ],
     [
      "3,4,5-Trimetoksibenzaldehid",
      "cid:6858"
     ],
     [
      "Ursan",
      "cid:9548870"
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
    "title": "Antioksidanlar (gıda)",
    "items": [
     [
      "Bütilated hidroksianizol",
      "cid:8456"
     ],
     [
      "Bütilated hidroksimetilfenol",
      "cid:6929"
     ],
     [
      "DL-α-Tokoferol",
      "cid:2116"
     ],
     [
      "Etil 3,4-dihidroksibenzoat",
      "cid:77547"
     ],
     [
      "Heksilresorsinol",
      "cid:3610"
     ],
     [
      "Nordihidroguaretik asit",
      "cid:4534"
     ],
     [
      "D-Tartarik asit",
      "cid:439655"
     ],
     [
      "meso-Tartarik asit",
      "cid:447315"
     ]
    ]
   },
   {
    "title": "Aroma ve tat maddeleri (A–E)",
    "items": [
     [
      "L-Alanil-L-glutamin",
      "cid:123935"
     ],
     [
      "Alil kaproat",
      "cid:31266"
     ],
     [
      "Alil merkaptan",
      "cid:13367"
     ],
     [
      "Alil metil sülfür",
      "cid:66282"
     ],
     [
      "Alil propil disülfür",
      "cid:16591"
     ],
     [
      "4-Alil-2,6-dimetoksifenol",
      "cid:226486"
     ],
     [
      "(+)-S-Alilsistein",
      "cid:9793905"
     ],
     [
      "Amil asetat",
      "cid:12348"
     ],
     [
      "Amil benzoat",
      "cid:16296"
     ],
     [
      "Amil bütirat",
      "cid:10890"
     ],
     [
      "Amil laktat",
      "cid:101145"
     ],
     [
      "Amil propionat",
      "cid:12217"
     ],
     [
      "Amil salisilat",
      "cid:16299"
     ],
     [
      "Amilsinamaldehid",
      "cid:31209"
     ],
     [
      "α-Amilsinamaldehid, (E)-",
      "cid:1623625"
     ],
     [
      "1-Amino-2-propanol",
      "cid:4"
     ],
     [
      "2-Amino-3-hidroksibutanoik asit",
      "cid:205"
     ],
     [
      "2-Amino-3-metilpentanoik asit",
      "cid:791"
     ],
     [
      "2'-Aminoasetofenon",
      "cid:11086"
     ],
     [
      "P-Anisik asit",
      "cid:7478"
     ],
     [
      "O-Anisik asit",
      "cid:11370"
     ],
     [
      "Asetal",
      "cid:7765"
     ],
     [
      "2-Asetil-1-pirolin",
      "cid:522834"
     ],
     [
      "2-Asetilfuran",
      "cid:14505"
     ],
     [
      "2-Asetilnaftalen",
      "cid:7122"
     ],
     [
      "1-Asetilnaftalen",
      "cid:13663"
     ],
     [
      "Asetilpirazin",
      "cid:30914"
     ],
     [
      "2-Asetilpiridin",
      "cid:14286"
     ],
     [
      "3-Asetilpiridin",
      "cid:9589"
     ],
     [
      "4-Asetilpiridin",
      "cid:14282"
     ],
     [
      "2-Asetilpirol",
      "cid:14079"
     ],
     [
      "2-Asetiltiyazol",
      "cid:520108"
     ],
     [
      "2-Asetiltiyofen",
      "cid:6920"
     ],
     [
      "Asetoin",
      "cid:179"
     ],
     [
      "Asetosiringon",
      "cid:17198"
     ],
     [
      "Atrarik asit",
      "cid:78435"
     ],
     [
      "Benzaldehid dimetil asetal",
      "cid:62375"
     ],
     [
      "Benzenepropanal",
      "cid:7707"
     ],
     [
      "Benzenepropanoik asit",
      "cid:107"
     ],
     [
      "Benzenepropanol",
      "cid:31234"
     ],
     [
      "Benzil asetoasetat",
      "cid:142266"
     ],
     [
      "Benzil aseton",
      "cid:17355"
     ],
     [
      "Benzil bütirat",
      "cid:7650"
     ],
     [
      "Benzil etil eter",
      "cid:10873"
     ],
     [
      "Benzil format",
      "cid:7708"
     ],
     [
      "Benzil izotiyosiyanat",
      "cid:2346"
     ],
     [
      "Benzil merkaptan",
      "cid:7509"
     ],
     [
      "Benzil metil eter",
      "cid:10869"
     ],
     [
      "Benzil propionat",
      "cid:31219"
     ],
     [
      "Benzil salisilat",
      "cid:8363"
     ],
     [
      "Benzil sinamat",
      "cid:5273469"
     ],
     [
      "β-Bisabolen",
      "cid:10104370"
     ],
     [
      "Bisabolol",
      "cid:442343"
     ],
     [
      "Bornil asetat, (-)-",
      "cid:93009"
     ],
     [
      "β-Burbonen",
      "cid:62566"
     ],
     [
      "3-Buten-2-ol",
      "cid:11716"
     ],
     [
      "2-Butenoik asit",
      "cid:19499"
     ],
     [
      "2-Butenoik asit, 2-metil-",
      "cid:6656"
     ],
     [
      "2-Butenoik asit, etil ester",
      "cid:12191"
     ],
     [
      "2-Butoksietanol",
      "cid:8133"
     ],
     [
      "Bütan, 1-(metiltiyo)-",
      "cid:12339"
     ],
     [
      "2,3-Bütanediol",
      "cid:262"
     ],
     [
      "1,4-Bütaneditiyol",
      "cid:79148"
     ],
     [
      "Bütanetiyol",
      "cid:8012"
     ],
     [
      "2-Bütanetiyol",
      "cid:10560"
     ],
     [
      "1-Bütanol",
      "cid:263"
     ],
     [
      "sec-Bütil asetat",
      "cid:7758"
     ],
     [
      "Bütil benzoat",
      "cid:8698"
     ],
     [
      "Bütil bütirat",
      "cid:7983"
     ],
     [
      "Bütil disülfür",
      "cid:12386"
     ],
     [
      "Bütil format",
      "cid:11614"
     ],
     [
      "sec-Bütil format",
      "cid:79049"
     ],
     [
      "Bütil heksanoat",
      "cid:12294"
     ],
     [
      "Bütil laktat",
      "cid:8738"
     ],
     [
      "Bütil laurat",
      "cid:61015"
     ],
     [
      "Bütil propionat",
      "cid:11529"
     ],
     [
      "tert-Bütil propionat",
      "cid:88561"
     ],
     [
      "4-tert-Bütilfenol",
      "cid:7393"
     ],
     [
      "Bütilftalid",
      "cid:61361"
     ],
     [
      "Bütilideneftalid",
      "cid:5352899"
     ],
     [
      "3-Bütilpiridin",
      "cid:10874"
     ],
     [
      "2-Bütilpiridin",
      "cid:78750"
     ],
     [
      "Bütiramit",
      "cid:10927"
     ],
     [
      "Bütirofenon",
      "cid:10315"
     ],
     [
      "β-DAMASCONE",
      "cid:5374527"
     ],
     [
      "β-Damasenon",
      "cid:5366074"
     ],
     [
      "2,4-Dekadienal",
      "cid:5283349"
     ],
     [
      "γ-Dekalakton",
      "cid:12813"
     ],
     [
      "δ-Dekalakton",
      "cid:12810"
     ],
     [
      "Dekanal",
      "cid:8175"
     ],
     [
      "2-Dekanon",
      "cid:12741"
     ],
     [
      "9-Desen-1-ol",
      "cid:25612"
     ],
     [
      "9-Desenoik asit",
      "cid:61743"
     ],
     [
      "trans-2-Desenoik asit",
      "cid:5282724"
     ],
     [
      "Desil asetat",
      "cid:8167"
     ],
     [
      "Dialil trisülfid",
      "cid:16315"
     ],
     [
      "Diamil sülfür",
      "cid:13382"
     ],
     [
      "Diaseton alkol",
      "cid:31256"
     ],
     [
      "Dibenzil disülfür",
      "cid:9012"
     ],
     [
      "Dibenzil eter",
      "cid:7657"
     ],
     [
      "Dibenzil keton",
      "cid:7593"
     ],
     [
      "Dibutil süksinat",
      "cid:8830"
     ],
     [
      "Dibutil sülfür",
      "cid:11002"
     ],
     [
      "Dietil adipat",
      "cid:8844"
     ],
     [
      "Dietil disülfür",
      "cid:8077"
     ],
     [
      "Dietil fumarat",
      "cid:638144"
     ],
     [
      "Dietil glutarat",
      "cid:13163"
     ],
     [
      "Dietil karbonat",
      "cid:7766"
     ],
     [
      "Dietil malat",
      "cid:24197"
     ],
     [
      "Dietil maleat",
      "cid:5271566"
     ],
     [
      "Dietil oksalat",
      "cid:7268"
     ],
     [
      "Dietil sebakat",
      "cid:8049"
     ],
     [
      "Dietil süksinat",
      "cid:31249"
     ],
     [
      "Dietoksimetan",
      "cid:10024"
     ],
     [
      "Difenil disülfür",
      "cid:13436"
     ],
     [
      "Dihidrojasmon",
      "cid:62378"
     ],
     [
      "3,4-Dihidroksibenzaldehid",
      "cid:8768"
     ],
     [
      "2,4-Dihidroksibenzoik asit",
      "cid:1491"
     ],
     [
      "7,8-Dihidroksiflavon",
      "cid:1880"
     ],
     [
      "Dihidrokumarin",
      "cid:660"
     ],
     [
      "Dihidromirsenol",
      "cid:29096"
     ],
     [
      "Diizobutil adipat",
      "cid:8831"
     ],
     [
      "Diizopropil adipat",
      "cid:23368"
     ],
     [
      "2,3-Dimerkaptopropan",
      "cid:61217"
     ],
     [
      "Dimetil benzil karbinil asetat",
      "cid:9024"
     ],
     [
      "Dimetil malonat",
      "cid:7943"
     ],
     [
      "P-α-dimetil stiren",
      "cid:62385"
     ],
     [
      "Dimetil süksinat",
      "cid:7820"
     ],
     [
      "Dimetil trisülfid",
      "cid:19310"
     ],
     [
      "3,7-Dimetil-1-oktanol",
      "cid:7792"
     ],
     [
      "3,5-Dimetil-1,2-siklopentanedion",
      "cid:61634"
     ],
     [
      "3,3-Dimetil-2-bütanol",
      "cid:10045"
     ],
     [
      "2,6-Dimetil-4-heptanol",
      "cid:7957"
     ],
     [
      "(+-)-2,6-Dimetil-5-heptenal",
      "cid:61016"
     ],
     [
      "Dimetiladipat",
      "cid:12329"
     ],
     [
      "2,6-Dimetilfenol",
      "cid:11335"
     ],
     [
      "2,3-Dimetilfenol",
      "cid:10687"
     ],
     [
      "2,4-Dimetilfenol",
      "cid:7771"
     ],
     [
      "3,4-Dimetilfenol",
      "cid:7249"
     ],
     [
      "3,5-Dimetilfenol",
      "cid:7948"
     ],
     [
      "2,5-Dimetilfenol",
      "cid:7267"
     ],
     [
      "2,5-Dimetilfuran",
      "cid:12266"
     ],
     [
      "2,2-Dimetilheksan",
      "cid:11551"
     ],
     [
      "2,4-Dimetilheksan",
      "cid:11511"
     ],
     [
      "2,5-Dimetilpirazin",
      "cid:31252"
     ],
     [
      "2,3-Dimetilpirazin",
      "cid:22201"
     ],
     [
      "2,6-Dimetilpirazin",
      "cid:7938"
     ],
     [
      "2,4-Dimetilpiridin",
      "cid:7936"
     ],
     [
      "3,5-Dimetilpiridin",
      "cid:11565"
     ],
     [
      "3,4-Dimetilpiridin",
      "cid:11417"
     ],
     [
      "2,5-Dimetiltetrahidrofuran",
      "cid:13855"
     ],
     [
      "2,4-Dimetiltiyazol",
      "cid:10934"
     ],
     [
      "4,5-Dimetiltiyazol",
      "cid:62510"
     ],
     [
      "2,5-Dimetiltiyofen",
      "cid:12514"
     ],
     [
      "6,10-Dimetilundeka-5,9-dien-2-on",
      "cid:19633"
     ],
     [
      "1,4-Dimetoksibenzen",
      "cid:9016"
     ],
     [
      "1,3-Dimetoksibenzen",
      "cid:9025"
     ],
     [
      "1,1-Dimetoksietan",
      "cid:10795"
     ],
     [
      "2,6-Dimetoksifenol",
      "cid:7041"
     ],
     [
      "Dimetoksimetan",
      "cid:8020"
     ],
     [
      "1,1-Dimetoksipropan",
      "cid:20859"
     ],
     [
      "Dipropil disülfür",
      "cid:12377"
     ],
     [
      "1,4-Ditiyan",
      "cid:10452"
     ],
     [
      "DL-Alanin",
      "cid:602"
     ],
     [
      "Dl-fenilalanin",
      "cid:994"
     ],
     [
      "DL-Serin",
      "cid:617"
     ],
     [
      "DL-Valin",
      "cid:1182"
     ],
     [
      "γ-Dodekalakton",
      "cid:16821"
     ],
     [
      "δ-Dodekalakton",
      "cid:12844"
     ],
     [
      "Dodekan-2-ol",
      "cid:25045"
     ],
     [
      "Dodekanal",
      "cid:8194"
     ],
     [
      "1-Dodekanetiyol",
      "cid:8195"
     ],
     [
      "2-Dodekanon",
      "cid:22556"
     ],
     [
      "2-Dodesenal",
      "cid:5283361"
     ],
     [
      "(E,E)-2,6-Nonadienal",
      "cid:636687"
     ],
     [
      "(E)-2-Oktenal",
      "cid:5283324"
     ],
     [
      "(2E)-2-Pentenoik asit",
      "cid:638122"
     ],
     [
      "(E)-2-Tetradesenal",
      "cid:5283366"
     ]
    ]
   },
   {
    "title": "Aroma ve tat maddeleri (E–İ)",
    "items": [
     [
      "(E)-2-Undesenal",
      "cid:5283356"
     ],
     [
      "(2E)-Desenal",
      "cid:5283345"
     ],
     [
      "Elemen",
      "cid:12309449"
     ],
     [
      "Elemisin",
      "cid:10248"
     ],
     [
      "Elemol",
      "cid:92138"
     ],
     [
      "1,2-Etaneditiyol",
      "cid:10902"
     ],
     [
      "1,1-Etaneditiyol",
      "cid:33645"
     ],
     [
      "Etil 2-aminobenzoat",
      "cid:6877"
     ],
     [
      "Etil 2-metilbutirat",
      "cid:24020"
     ],
     [
      "Etil 3-fenilpropionat",
      "cid:16237"
     ],
     [
      "Etil 3-hidroksibutirat",
      "cid:62572"
     ],
     [
      "Etil akrilat",
      "cid:8821"
     ],
     [
      "Etil anisat",
      "cid:60979"
     ],
     [
      "Etil benzoilasetat",
      "cid:7170"
     ],
     [
      "Etil dodekanoat",
      "cid:7800"
     ],
     [
      "Etil fenilasetat",
      "cid:7590"
     ],
     [
      "Etil heptanoat",
      "cid:7797"
     ],
     [
      "Etil izobutirat",
      "cid:7342"
     ],
     [
      "Etil izotiyosiyanat",
      "cid:10966"
     ],
     [
      "Etil izovalerat",
      "cid:7945"
     ],
     [
      "Etil kaprat",
      "cid:8048"
     ],
     [
      "Etil levulinat",
      "cid:10883"
     ],
     [
      "Etil linolenat",
      "cid:5367460"
     ],
     [
      "Etil maltol",
      "cid:21059"
     ],
     [
      "Etil metakrilat",
      "cid:7343"
     ],
     [
      "Etil metil sülfür",
      "cid:12230"
     ],
     [
      "Etil miristat",
      "cid:31283"
     ],
     [
      "Etil nikotinat",
      "cid:69188"
     ],
     [
      "Etil nonanoat",
      "cid:31251"
     ],
     [
      "Etil oktanoat",
      "cid:7799"
     ],
     [
      "Etil ortoformat",
      "cid:31214"
     ],
     [
      "Etil piruvat",
      "cid:12041"
     ],
     [
      "Etil propionat",
      "cid:7749"
     ],
     [
      "Etil salisilat",
      "cid:8365"
     ],
     [
      "Etil sikloheksanoat",
      "cid:18686"
     ],
     [
      "Etil sinamat",
      "cid:637758"
     ],
     [
      "Etil sülfür",
      "cid:9609"
     ],
     [
      "Etil trans-krotonat",
      "cid:429065"
     ],
     [
      "Etil valerat",
      "cid:10882"
     ],
     [
      "2-Etil-1-bütanol",
      "cid:7358"
     ],
     [
      "5-Etil-2-metilpiridin",
      "cid:7728"
     ],
     [
      "3-Etil-2,5-dimetilpirazin",
      "cid:25916"
     ],
     [
      "2-Etil-3,5-dimetilpirazin",
      "cid:26334"
     ],
     [
      "1-Etil-4-metoksibenzen",
      "cid:73690"
     ],
     [
      "4-Etilbenzaldehit",
      "cid:20861"
     ],
     [
      "2-Etilbutiraldehid",
      "cid:7359"
     ],
     [
      "2-Etilbutirik asit",
      "cid:6915"
     ],
     [
      "Etilen brasilat",
      "cid:61014"
     ],
     [
      "4-Etilfenol",
      "cid:31242"
     ],
     [
      "2-Etilfenol",
      "cid:6997"
     ],
     [
      "3-Etilfenol",
      "cid:12101"
     ],
     [
      "2-Etilfuran",
      "cid:18554"
     ],
     [
      "4-Etilguaiakol",
      "cid:62465"
     ],
     [
      "2-Etilheksanal",
      "cid:31241"
     ],
     [
      "2-Etilheksanol",
      "cid:7720"
     ],
     [
      "2-Etilheksil asetat",
      "cid:7635"
     ],
     [
      "2-Etilheksil benzoat",
      "cid:94310"
     ],
     [
      "2-Etilpirazin",
      "cid:26331"
     ],
     [
      "2-Etilpiridin",
      "cid:7523"
     ],
     [
      "4-Etilpiridin",
      "cid:10822"
     ],
     [
      "3-Etilpiridin",
      "cid:10823"
     ],
     [
      "2-Etiltiyofen",
      "cid:13388"
     ],
     [
      "Etilvanilin",
      "cid:8467"
     ],
     [
      "4-Etoksifenol",
      "cid:12150"
     ],
     [
      "2-Etoksinaftalen",
      "cid:7129"
     ],
     [
      "Farnesen",
      "cid:5281516"
     ],
     [
      "Fenetil format",
      "cid:7711"
     ],
     [
      "Fenetil izotiyosiyanat",
      "cid:16741"
     ],
     [
      "Fenil asetaldehid dimetil asetal",
      "cid:60995"
     ],
     [
      "Fenil asetat",
      "cid:31229"
     ],
     [
      "Fenil bütirat",
      "cid:20354"
     ],
     [
      "1-Fenil-1-propanol",
      "cid:7147"
     ],
     [
      "2-Fenil-1-propanol",
      "cid:14295"
     ],
     [
      "1-Fenil-1-propanon",
      "cid:7148"
     ],
     [
      "1-Fenil-1,2-propanedion",
      "cid:11363"
     ],
     [
      "2-Fenil-2-propanol",
      "cid:12053"
     ],
     [
      "4-Fenil-3-buten-2-on",
      "cid:15909"
     ],
     [
      "Fenilasetaldehid",
      "cid:998"
     ],
     [
      "Fenilaseton",
      "cid:7678"
     ],
     [
      "2-Feniletanetiyol",
      "cid:78126"
     ],
     [
      "1-Feniletanol",
      "cid:7409"
     ],
     [
      "2-Feniletil asetat",
      "cid:7654"
     ],
     [
      "1-Feniletil asetat",
      "cid:62341"
     ],
     [
      "2-Fenilpropanal",
      "cid:7146"
     ],
     [
      "2-Fenilpropionik asit",
      "cid:10296"
     ],
     [
      "Fenkol",
      "cid:15406"
     ],
     [
      "(-)-Fenkon",
      "cid:82229"
     ],
     [
      "(+)-Fenkon",
      "cid:1201521"
     ],
     [
      "Fenoksiasetik asit",
      "cid:19188"
     ],
     [
      "Fenoksietil izobutirat",
      "cid:61005"
     ],
     [
      "Furaneol",
      "cid:19309"
     ],
     [
      "2-Furankarboksilik asit",
      "cid:6919"
     ],
     [
      "2-Furanmetanetiyol",
      "cid:7363"
     ],
     [
      "Furfuril alkol",
      "cid:7361"
     ],
     [
      "trans-Geranik asit",
      "cid:5275520"
     ],
     [
      "Geranil asetat",
      "cid:1549026"
     ],
     [
      "Geranil format",
      "cid:5282109"
     ],
     [
      "Geranilaseton",
      "cid:1549778"
     ],
     [
      "Glutamil-valil-glizin",
      "cid:121513936"
     ],
     [
      "2(5H)-Furanon",
      "cid:10341"
     ],
     [
      "Hedion",
      "cid:102861"
     ],
     [
      "Heks-3-enoik asit",
      "cid:20200"
     ],
     [
      "Heksadekanal",
      "cid:984"
     ],
     [
      "Heksadekanolid",
      "cid:7984"
     ],
     [
      "2,4-Heksadien-1-OL",
      "cid:8104"
     ],
     [
      "2,4-Heksadienal",
      "cid:637564"
     ],
     [
      "γ-Heksalakton",
      "cid:12756"
     ],
     [
      "δ-Heksalakton",
      "cid:13204"
     ],
     [
      "2,3-Heksanedion",
      "cid:19707"
     ],
     [
      "1,6-Heksaneditiyol",
      "cid:14491"
     ],
     [
      "1-Heksanetiyol",
      "cid:8106"
     ],
     [
      "3-Heksanol",
      "cid:12178"
     ],
     [
      "3-Heksanon",
      "cid:11509"
     ],
     [
      "2-Heksen-1-ol",
      "cid:5318042"
     ],
     [
      "3-Heksen-1-ol",
      "cid:10993"
     ],
     [
      "trans-3-Heksen-1-ol",
      "cid:5284503"
     ],
     [
      "5-Heksen-1-ol",
      "cid:69963"
     ],
     [
      "5-Heksen-2-on",
      "cid:7989"
     ],
     [
      "1-Heksen-3-on",
      "cid:15395"
     ],
     [
      "trans-2-Heksenal",
      "cid:5281168"
     ],
     [
      "2-Heksenil asetat, (2E)-",
      "cid:2733294"
     ],
     [
      "2-Heksenoik asit",
      "cid:14486"
     ],
     [
      "3-Heksenol",
      "cid:5281167"
     ],
     [
      "Heksil asetat",
      "cid:8908"
     ],
     [
      "Heksil benzoat",
      "cid:23235"
     ],
     [
      "Heksil bütirat",
      "cid:17525"
     ],
     [
      "Heksil format",
      "cid:61177"
     ],
     [
      "Heksil heksanoat",
      "cid:22873"
     ],
     [
      "Heksil metil eter",
      "cid:78484"
     ],
     [
      "Heksil salisilat",
      "cid:22629"
     ],
     [
      "Heksilamin",
      "cid:8102"
     ],
     [
      "α-Heksilsinamaldehid",
      "cid:1550884"
     ],
     [
      "2-Heksiltiyofen",
      "cid:87793"
     ],
     [
      "1-Heptadekanol",
      "cid:15076"
     ],
     [
      "2,4-Heptadienal",
      "cid:5283321"
     ],
     [
      "Heptanal",
      "cid:8130"
     ],
     [
      "1-Heptanetiyol",
      "cid:15422"
     ],
     [
      "Heptanol",
      "cid:8129"
     ],
     [
      "2-Heptanol",
      "cid:10976"
     ],
     [
      "3-Heptanol",
      "cid:11520"
     ],
     [
      "4-Heptanon",
      "cid:31246"
     ],
     [
      "3-Heptanon",
      "cid:7802"
     ],
     [
      "2-Heptenal",
      "cid:5283316"
     ],
     [
      "4-Heptenal, (4Z)-",
      "cid:5362814"
     ],
     [
      "Heptil asetat",
      "cid:8159"
     ],
     [
      "cis-3-HEXENYL asetat",
      "cid:5363388"
     ],
     [
      "1-Hidroksi-2-bütanon",
      "cid:521300"
     ],
     [
      "2-Hidroksi-2-sikloheksen-1-on",
      "cid:61502"
     ],
     [
      "2-Hidroksi-3-metil-2-siklopenten-1-on",
      "cid:6660"
     ],
     [
      "2-Hidroksi-4-metoksibenzaldehid",
      "cid:69600"
     ],
     [
      "4'-Hidroksiasetofenon",
      "cid:7469"
     ],
     [
      "Hidroksiaseton",
      "cid:8299"
     ],
     [
      "4-Hidroksibenzaldehid",
      "cid:126"
     ],
     [
      "4-Hidroksibenzil alkol",
      "cid:125"
     ],
     [
      "3-Hidroksibenzoik asit",
      "cid:7420"
     ],
     [
      "4-(4'-hidroksifenil)-2-Bütanon",
      "cid:21648"
     ],
     [
      "(+-)-2-Hidroksiizokaproik asit",
      "cid:92779"
     ],
     [
      "5-(Hidroksimetil)furfural",
      "cid:237332"
     ],
     [
      "Hidroksipiruvik asit",
      "cid:964"
     ],
     [
      "Hidroksisitronelal",
      "cid:7888"
     ],
     [
      "α-İonon",
      "cid:5282108"
     ],
     [
      "α-İron",
      "cid:5371002"
     ],
     [
      "İzoamil alkol",
      "cid:31260"
     ],
     [
      "İzoamil bütirat",
      "cid:7795"
     ],
     [
      "İzoamil format",
      "cid:8052"
     ],
     [
      "İzoamil izovalerat",
      "cid:12613"
     ],
     [
      "İzoamil merkaptan",
      "cid:10925"
     ],
     [
      "İzoamil propionat",
      "cid:7772"
     ],
     [
      "İzoamil salisilat",
      "cid:6874"
     ],
     [
      "İzoamil valerat",
      "cid:74901"
     ],
     [
      "İzoamilamin",
      "cid:7894"
     ],
     [
      "İzoborneol",
      "cid:6321405"
     ],
     [
      "İzobutil asetat",
      "cid:8038"
     ],
     [
      "İzobutil bütirat",
      "cid:10885"
     ],
     [
      "İzobutil format",
      "cid:10957"
     ],
     [
      "İzobutil izobutirat",
      "cid:7351"
     ],
     [
      "İzobutil keton",
      "cid:7958"
     ],
     [
      "İzobutil merkaptan",
      "cid:10558"
     ]
    ]
   },
   {
    "title": "Aroma ve tat maddeleri (İ–M)",
    "items": [
     [
      "İzobutil metakrilat",
      "cid:7352"
     ],
     [
      "İzobutil propionat",
      "cid:10895"
     ],
     [
      "2-İzobutil-3-metoksipirazin",
      "cid:32594"
     ],
     [
      "İzobutilamin",
      "cid:6558"
     ],
     [
      "İzofitol",
      "cid:10453"
     ],
     [
      "İzokaproaldehid",
      "cid:129"
     ],
     [
      "İzokaproik asit",
      "cid:12587"
     ],
     [
      "(+)-İzomenton",
      "cid:70962"
     ],
     [
      "İzoögenol",
      "cid:853433"
     ],
     [
      "İzopropenil asetat",
      "cid:7916"
     ],
     [
      "İzopropil asetat",
      "cid:7915"
     ],
     [
      "İzopropil benzoat",
      "cid:13654"
     ],
     [
      "İzopropil bütirat",
      "cid:61184"
     ],
     [
      "İzopropil dodekanoat",
      "cid:25068"
     ],
     [
      "İzopropil format",
      "cid:12257"
     ],
     [
      "İzopropil krotonat, (E)-",
      "cid:5354359"
     ],
     [
      "İzopropil miristat",
      "cid:8042"
     ],
     [
      "İzopropil propionat",
      "cid:12508"
     ],
     [
      "4-İzopropil-2-sikloheksenon",
      "cid:92780"
     ],
     [
      "2-İzopropil-3-metoksipirazin",
      "cid:33166"
     ],
     [
      "2-İzopropilfenol",
      "cid:6943"
     ],
     [
      "4-İzopropilfenol",
      "cid:7465"
     ],
     [
      "2-İzopropilpiridin",
      "cid:69523"
     ],
     [
      "(-)-İzopulegol",
      "cid:170833"
     ],
     [
      "Jasmon",
      "cid:1549018"
     ],
     [
      "trans-Jasmon",
      "cid:1549019"
     ],
     [
      "D-Kamfor",
      "cid:159055"
     ],
     [
      "Kariofilen oksit",
      "cid:1742210"
     ],
     [
      "Karveol",
      "cid:7438"
     ],
     [
      "Kavikol",
      "cid:68148"
     ],
     [
      "α-Keto-β-metilvalerik asit",
      "cid:47"
     ],
     [
      "Ketoizoforon",
      "cid:62374"
     ],
     [
      "Koniferaldehid",
      "cid:5280536"
     ],
     [
      "Kuminaldehid",
      "cid:326"
     ],
     [
      "Kuminol",
      "cid:325"
     ],
     [
      "Lauril laktat",
      "cid:22692"
     ],
     [
      "Limonen oksit",
      "cid:91496"
     ],
     [
      "Limonen, (-)-",
      "cid:439250"
     ],
     [
      "Linalil asetat",
      "cid:8294"
     ],
     [
      "Linalil benzoat",
      "cid:31353"
     ],
     [
      "Linalil heksanoat",
      "cid:564550"
     ],
     [
      "2,3-Lutidin",
      "cid:11420"
     ],
     [
      "Maltol",
      "cid:8369"
     ],
     [
      "(-)-Matairesinol",
      "cid:119205"
     ],
     [
      "P-ment-4(8)-en-3-on",
      "cid:6988"
     ],
     [
      "P-mentan-3-on",
      "cid:6986"
     ],
     [
      "P-Mentan-3,8-diol",
      "cid:556998"
     ],
     [
      "Mentil asetat",
      "cid:27867"
     ],
     [
      "L-mentil D-laktat",
      "cid:2724573"
     ],
     [
      "Mentofuran",
      "cid:329983"
     ],
     [
      "Mentol",
      "cid:16666"
     ],
     [
      "Merkaptoasetaldehid",
      "cid:77775"
     ],
     [
      "2-Merkaptoetanol",
      "cid:1567"
     ],
     [
      "3-Merkaptoheksanol",
      "cid:521348"
     ],
     [
      "3-Merkaptopropionik asit",
      "cid:6514"
     ],
     [
      "(+-)-2-Merkaptopropionik asit",
      "cid:62326"
     ],
     [
      "P-METHOXYCINNAMALDEHYDE",
      "cid:641294"
     ],
     [
      "P-METHYLACETOPHENONE",
      "cid:8500"
     ],
     [
      "Metil 10-undesenoat",
      "cid:8138"
     ],
     [
      "Metil 2-furoat",
      "cid:11902"
     ],
     [
      "Metil 2-metilbutirat",
      "cid:13357"
     ],
     [
      "Metil 3-fenilpropionat",
      "cid:7643"
     ],
     [
      "Metil 3-hidroksibutirat",
      "cid:15146"
     ],
     [
      "Metil 4-metilbenzoat",
      "cid:7455"
     ],
     [
      "Metil anisat",
      "cid:8499"
     ],
     [
      "Metil asetoasetat",
      "cid:7757"
     ],
     [
      "Metil bütirat",
      "cid:12180"
     ],
     [
      "Metil diizopropil propionamit",
      "cid:65300"
     ],
     [
      "Metil fenilasetat",
      "cid:7559"
     ],
     [
      "Metil heksanoat",
      "cid:7824"
     ],
     [
      "Metil heptanoat",
      "cid:7826"
     ],
     [
      "Metil izobutil keton",
      "cid:7909"
     ],
     [
      "Metil izobutirat",
      "cid:11039"
     ],
     [
      "Metil izoögenol",
      "cid:7128"
     ],
     [
      "Metil izovalerat",
      "cid:11160"
     ],
     [
      "(-)-Metil jasmonat",
      "cid:5281929"
     ],
     [
      "Metil krotonat",
      "cid:638132"
     ],
     [
      "Metil laurat",
      "cid:8139"
     ],
     [
      "Metil levulinat",
      "cid:69354"
     ],
     [
      "Metil linolenat",
      "cid:5319706"
     ],
     [
      "S-Metil metanetiyosülfonat",
      "cid:18064"
     ],
     [
      "Metil miristat",
      "cid:31284"
     ],
     [
      "Metil N-metilantranilat",
      "cid:6826"
     ],
     [
      "Metil nikotinat",
      "cid:7151"
     ],
     [
      "Metil nonanoat",
      "cid:15606"
     ],
     [
      "Metil palmitat",
      "cid:8181"
     ],
     [
      "Metil piruvat",
      "cid:11748"
     ],
     [
      "Metil propil sulfid",
      "cid:19754"
     ],
     [
      "Metil propionat",
      "cid:11124"
     ],
     [
      "Metil sikloheksanekarboksilat",
      "cid:20748"
     ],
     [
      "Metil sinamat",
      "cid:637520"
     ],
     [
      "Metil valerat",
      "cid:12206"
     ],
     [
      "Metil vanilat",
      "cid:19844"
     ],
     [
      "2-Metil-1-bütanol",
      "cid:8723"
     ],
     [
      "2-Metil-1-fenil-2-propanol",
      "cid:7531"
     ],
     [
      "4-Metil-1-pentanol",
      "cid:12296"
     ],
     [
      "3-Metil-1-pentanol",
      "cid:11508"
     ],
     [
      "3-Metil-2-buten-1-OL",
      "cid:11173"
     ],
     [
      "3-Metil-2-butenal",
      "cid:61020"
     ],
     [
      "2-Metil-2-butenal",
      "cid:10336"
     ],
     [
      "3-Metil-2-butenoik asit",
      "cid:10931"
     ],
     [
      "2-Metil-2-bütanol",
      "cid:6405"
     ],
     [
      "3-Metil-2-bütanol",
      "cid:11732"
     ],
     [
      "3-Metil-2-bütanon",
      "cid:11251"
     ],
     [
      "3-Metil-2-oksobutanoik asit",
      "cid:49"
     ],
     [
      "4-Metil-2-oksovalerik asit",
      "cid:70"
     ],
     [
      "4-Metil-2-pentanol",
      "cid:7910"
     ],
     [
      "2-Metil-2-pentenoik asit",
      "cid:5365909"
     ],
     [
      "3-Metil-2-sikloheksen-1-on",
      "cid:14511"
     ],
     [
      "4-Metil-2,6-dimetoksifenol",
      "cid:240925"
     ],
     [
      "2-Metil-3-furantiyol",
      "cid:34286"
     ],
     [
      "5-Metil-3-heptanon",
      "cid:7822"
     ],
     [
      "3-Metil-3-pentanol",
      "cid:6493"
     ],
     [
      "3-Metil-4-(2,6,6-trimetil-2-sikloheksen-1-il)-3-buten-2-on",
      "cid:5372174"
     ],
     [
      "2-Metil-5-(1-metiletenil)sikloheksanol",
      "cid:12072"
     ],
     [
      "4-Metil-5-(2-hidroksietil)tiyazol",
      "cid:1136"
     ],
     [
      "6-Metil-5-hepten-2-ol",
      "cid:20745"
     ],
     [
      "6-Metil-5-hepten-2-on",
      "cid:9862"
     ],
     [
      "4-Metilanizol",
      "cid:7731"
     ],
     [
      "2-Metilanizol",
      "cid:33637"
     ],
     [
      "2-Metilasetofenon",
      "cid:11340"
     ],
     [
      "4-Metilbenzaldehid",
      "cid:7725"
     ],
     [
      "2-Metilbenzaldehid",
      "cid:10722"
     ],
     [
      "3-Metilbenzaldehid",
      "cid:12105"
     ],
     [
      "4-Metilbenzil alkol",
      "cid:11505"
     ],
     [
      "2-Metilbenzofuran",
      "cid:20263"
     ],
     [
      "2-Metilbenzoksazol",
      "cid:7225"
     ],
     [
      "4-Metilbifenil",
      "cid:12566"
     ],
     [
      "3-Metilbutanal",
      "cid:11552"
     ],
     [
      "2-Metilbutanal",
      "cid:7284"
     ],
     [
      "2-Metilbutanoik asit",
      "cid:8314"
     ],
     [
      "2-Metilbutil asetat",
      "cid:12209"
     ],
     [
      "2-Metilbutilamin",
      "cid:7283"
     ],
     [
      "3-(3,4-metilenedioksifenil)-2-Metilpropanal",
      "cid:64805"
     ],
     [
      "2-Metilfuran",
      "cid:10797"
     ],
     [
      "5-Metilfurfural",
      "cid:12097"
     ],
     [
      "Metilglioksal",
      "cid:880"
     ],
     [
      "2-Metilheksanoik asit",
      "cid:20653"
     ],
     [
      "5-Metilheksanoik asit",
      "cid:12344"
     ],
     [
      "2-Metilheptanoik asit",
      "cid:14475"
     ],
     [
      "2-Metilindol",
      "cid:7224"
     ],
     [
      "6-Metilkinolin",
      "cid:7059"
     ],
     [
      "6-Metilkumarin",
      "cid:7092"
     ],
     [
      "1-Metilnaftalen",
      "cid:7002"
     ],
     [
      "Metilögenol",
      "cid:7127"
     ],
     [
      "2-Metilpent-2-en-1-oik asit",
      "cid:18458"
     ],
     [
      "2-Metilpentaldehid",
      "cid:31245"
     ],
     [
      "2-Metilpentan-2-ol",
      "cid:11543"
     ],
     [
      "3-Metilpentan-2-ol",
      "cid:11261"
     ],
     [
      "3-Metilpentan-2-on",
      "cid:11262"
     ],
     [
      "3-Metilpentanoik asit",
      "cid:7755"
     ],
     [
      "2-Metilpiperidin",
      "cid:7974"
     ],
     [
      "2-Metilpirazin",
      "cid:7976"
     ],
     [
      "2-Metilsikloheksanon",
      "cid:11419"
     ],
     [
      "4-Metilsikloheksanon",
      "cid:11525"
     ],
     [
      "3-Metilsikloheksanon",
      "cid:11567"
     ],
     [
      "2-Metiltiyazol",
      "cid:77129"
     ],
     [
      "4-Metiltiyazol",
      "cid:12748"
     ],
     [
      "3-(metiltiyo)-1-Propanol",
      "cid:10448"
     ],
     [
      "4-(metiltiyo)-2-Oksobutirik asit",
      "cid:473"
     ],
     [
      "2-(Metiltiyo)etanol",
      "cid:78925"
     ],
     [
      "2-Metiltiyofen",
      "cid:11126"
     ],
     [
      "3-Metiltiyofen",
      "cid:12024"
     ],
     [
      "2-Metilundekanal",
      "cid:61031"
     ],
     [
      "2-Metilvalerik asit",
      "cid:7341"
     ],
     [
      "Metiyonal",
      "cid:18635"
     ],
     [
      "Metiyonin",
      "cid:876"
     ],
     [
      "2-Metoksi-4-metilfenol",
      "cid:7144"
     ],
     [
      "4'-Metoksiasetofenon",
      "cid:7476"
     ],
     [
      "2-Metoksibenzaldehid",
      "cid:8658"
     ],
     [
      "3-Metoksibenzaldehid",
      "cid:11569"
     ],
     [
      "4-Metoksibenzil alkol",
      "cid:7738"
     ],
     [
      "4-Metoksibenzil format",
      "cid:61054"
     ],
     [
      "3-Metoksibenzoik asit",
      "cid:11461"
     ],
     [
      "3-Metoksifenol",
      "cid:9007"
     ],
     [
      "6-Metoksikinolin",
      "cid:14860"
     ],
     [
      "2-Metoksinaftalen",
      "cid:7119"
     ],
     [
      "1-Metoksinaftalen",
      "cid:16668"
     ]
    ]
   },
   {
    "title": "Aroma ve tat maddeleri (M–Z)",
    "items": [
     [
      "2-Metoksipirazin",
      "cid:18467"
     ],
     [
      "2-Metoksipiridin",
      "cid:74201"
     ],
     [
      "O-Metoksisinamaldehid, (E)-",
      "cid:641298"
     ],
     [
      "Mirisitrin",
      "cid:5281673"
     ],
     [
      "Mirtenal",
      "cid:61130"
     ],
     [
      "(+-)-Mirtenol",
      "cid:10582"
     ],
     [
      "Muskon",
      "cid:10947"
     ],
     [
      "2-Naftalenetiyol",
      "cid:7058"
     ],
     [
      "(+)-Neomentol",
      "cid:439263"
     ],
     [
      "Neral",
      "cid:643779"
     ],
     [
      "Neril asetat",
      "cid:1549025"
     ],
     [
      "Non-2-enal",
      "cid:17166"
     ],
     [
      "2,4-Nonadienal",
      "cid:5283339"
     ],
     [
      "γ-Nonalakton",
      "cid:7710"
     ],
     [
      "Nonanal",
      "cid:31289"
     ],
     [
      "1-Nonanol",
      "cid:8914"
     ],
     [
      "2-Nonanol",
      "cid:12367"
     ],
     [
      "2-Nonanon",
      "cid:13187"
     ],
     [
      "3-Nonanon",
      "cid:61235"
     ],
     [
      "1-Nonen",
      "cid:31285"
     ],
     [
      "2-Nonenal",
      "cid:5283335"
     ],
     [
      "Nonil asetat",
      "cid:8918"
     ],
     [
      "Nopol",
      "cid:31408"
     ],
     [
      "Oksasikloheptadek-8-en-2-on, (8Z)-",
      "cid:5365703"
     ],
     [
      "2-Oksobutanoik asit",
      "cid:58"
     ],
     [
      "Okt-2-enal",
      "cid:16900"
     ],
     [
      "γ-Oktalakton",
      "cid:7704"
     ],
     [
      "Oktanal",
      "cid:454"
     ],
     [
      "1,8-Oktaneditiyol",
      "cid:14493"
     ],
     [
      "2-Oktanol",
      "cid:20083"
     ],
     [
      "3-Oktanol",
      "cid:11527"
     ],
     [
      "2-Oktanon",
      "cid:8093"
     ],
     [
      "3-Oktanon",
      "cid:246728"
     ],
     [
      "1-Okten",
      "cid:8125"
     ],
     [
      "1-Okten-3-ol",
      "cid:18827"
     ],
     [
      "1-Okten-3-on",
      "cid:61346"
     ],
     [
      "4-Okten-3-on",
      "cid:84216"
     ],
     [
      "Oktil asetat",
      "cid:8164"
     ],
     [
      "Oktil bütirat",
      "cid:61030"
     ],
     [
      "Oktil format",
      "cid:8176"
     ],
     [
      "Oktil kaprilat",
      "cid:61294"
     ],
     [
      "Oleil alkol",
      "cid:5284499"
     ],
     [
      "β-Osimen",
      "cid:18756"
     ],
     [
      "β-Osimen, (3Z)-",
      "cid:5320250"
     ],
     [
      "Ögenil asetat",
      "cid:7136"
     ],
     [
      "Paradol",
      "cid:94378"
     ],
     [
      "Pelitorin",
      "cid:5318516"
     ],
     [
      "2,3,4,5,6-Penta-O-asetil-D-glukoz",
      "cid:92972"
     ],
     [
      "Pentadekalakton",
      "cid:235414"
     ],
     [
      "Pentadekan",
      "cid:12391"
     ],
     [
      "1-Pentadekanol",
      "cid:12397"
     ],
     [
      "2-Pentadekanon",
      "cid:61303"
     ],
     [
      "2,3-Pentanedion",
      "cid:11747"
     ],
     [
      "1-Pentanetiyol",
      "cid:8067"
     ],
     [
      "3-Pentanol",
      "cid:11428"
     ],
     [
      "2-Pentanol",
      "cid:22386"
     ],
     [
      "4-Penten-1-OL",
      "cid:13181"
     ],
     [
      "2-Penten-1-ol",
      "cid:5364920"
     ],
     [
      "3-Penten-2-on",
      "cid:637920"
     ],
     [
      "1-Penten-3-ol",
      "cid:12020"
     ],
     [
      "1-Penten-3-on",
      "cid:15394"
     ],
     [
      "4-Pentenal",
      "cid:16418"
     ],
     [
      "4-Pentenoik asit",
      "cid:61138"
     ],
     [
      "Pentil format",
      "cid:12529"
     ],
     [
      "6-N-pentil-2H-piran-2-on",
      "cid:33960"
     ],
     [
      "Pentilamin",
      "cid:8060"
     ],
     [
      "2-Pentilfuran",
      "cid:19602"
     ],
     [
      "Perilil alkol",
      "cid:10819"
     ],
     [
      "α-Pinen, (+)-",
      "cid:82227"
     ],
     [
      "Piperitenon",
      "cid:381152"
     ],
     [
      "(+-)-Piperiton",
      "cid:6987"
     ],
     [
      "Piperonal",
      "cid:8438"
     ],
     [
      "Piperonil alkol",
      "cid:10322"
     ],
     [
      "Pirol-2-karboksaldehid",
      "cid:13854"
     ],
     [
      "1-Pirolin",
      "cid:79803"
     ],
     [
      "Prenil asetat",
      "cid:14489"
     ],
     [
      "1,3-Propaneditiyol",
      "cid:8013"
     ],
     [
      "1,1-Propaneditiyol",
      "cid:6428546"
     ],
     [
      "2-Propanetiyol",
      "cid:6364"
     ],
     [
      "2-Propenoik asit, 3-fenil-",
      "cid:8784"
     ],
     [
      "Propil benzoat",
      "cid:16846"
     ],
     [
      "Propil bütirat",
      "cid:7770"
     ],
     [
      "Propil format",
      "cid:8073"
     ],
     [
      "Propil laktat, (+-)-",
      "cid:92821"
     ],
     [
      "Propil levulinat",
      "cid:221069"
     ],
     [
      "Propil merkaptan",
      "cid:7848"
     ],
     [
      "Propil piruvat",
      "cid:523918"
     ],
     [
      "Propil propionat",
      "cid:7803"
     ],
     [
      "Propil sülfür",
      "cid:8118"
     ],
     [
      "Propilen glikol diasetat",
      "cid:12198"
     ],
     [
      "4-Propilfenol",
      "cid:12580"
     ],
     [
      "2-Propilfenol",
      "cid:12570"
     ],
     [
      "4-Propilguaiakol",
      "cid:17739"
     ],
     [
      "2-Propilpiridin",
      "cid:69320"
     ],
     [
      "Protokatekuik asit",
      "cid:72"
     ],
     [
      "Psödoionon",
      "cid:1757003"
     ],
     [
      "Roz oksit",
      "cid:27866"
     ],
     [
      "Sec-amil asetat",
      "cid:12278"
     ],
     [
      "Sedran-8-ol",
      "cid:522667"
     ],
     [
      "Setil alkol",
      "cid:2682"
     ],
     [
      "Siklamen aldehit",
      "cid:517827"
     ],
     [
      "Sikloheksaneasetik asit",
      "cid:21363"
     ],
     [
      "Sikloheksaneetil asetat",
      "cid:30771"
     ],
     [
      "Sikloheksanekarboksamit, N-etil-5-metil-2-(1-metiletil)-",
      "cid:62907"
     ],
     [
      "Sikloheksanekarboksilik asit",
      "cid:7413"
     ],
     [
      "2-Sikloheksen-1-on",
      "cid:13594"
     ],
     [
      "Sikloheksil asetat",
      "cid:12146"
     ],
     [
      "Sikloheksil format",
      "cid:20358"
     ],
     [
      "2-Sikloheksiletanol",
      "cid:20508"
     ],
     [
      "Siklopentanetiyol",
      "cid:15510"
     ],
     [
      "Siklopentanol",
      "cid:7298"
     ],
     [
      "2-Siklopenten-1-on, 3-metil-2-(2Z)-2-pentenil-",
      "cid:10261"
     ],
     [
      "β-Siklositral",
      "cid:9895"
     ],
     [
      "P-simen-8-ol",
      "cid:14529"
     ],
     [
      "Sinamil alkol",
      "cid:5315892"
     ],
     [
      "Sinamil asetat",
      "cid:5282110"
     ],
     [
      "Sinamil sinamat",
      "cid:1550890"
     ],
     [
      "Sinapaldehid",
      "cid:5280802"
     ],
     [
      "Siringaldehid",
      "cid:8655"
     ],
     [
      "Siringik asit",
      "cid:10742"
     ],
     [
      "Sitronelik asit",
      "cid:10402"
     ],
     [
      "Sitronelil asetat",
      "cid:9017"
     ],
     [
      "Sitronelil format",
      "cid:7778"
     ],
     [
      "Sitroneloksiasetaldehid",
      "cid:61401"
     ],
     [
      "Sklareol",
      "cid:163263"
     ],
     [
      "Sotolon",
      "cid:62835"
     ],
     [
      "Stiren",
      "cid:7501"
     ],
     [
      "Terpin",
      "cid:6651"
     ],
     [
      "α-Terpinen",
      "cid:7462"
     ],
     [
      "Terpinen-4-ol",
      "cid:11230"
     ],
     [
      "β-Terpineol",
      "cid:8748"
     ],
     [
      "α-Terpinil asetat",
      "cid:111037"
     ],
     [
      "Tetradekan",
      "cid:12389"
     ],
     [
      "Tetradekanal",
      "cid:31291"
     ],
     [
      "Tetrahidrofurfuril alkol",
      "cid:7360"
     ],
     [
      "Tetrahidrolinalool",
      "cid:6548"
     ],
     [
      "Tetrametilpirazin",
      "cid:14296"
     ],
     [
      "Tiglik aldehit",
      "cid:5321950"
     ],
     [
      "Timil metil eter",
      "cid:14104"
     ],
     [
      "Tiyoanizol",
      "cid:7520"
     ],
     [
      "Tiyoasetik asit",
      "cid:10484"
     ],
     [
      "2-Tiyofenemetanol",
      "cid:69467"
     ],
     [
      "2-Tiyofenetiyol",
      "cid:522674"
     ],
     [
      "2-Tiyokresol",
      "cid:8712"
     ],
     [
      "Tributirin",
      "cid:6050"
     ],
     [
      "2-Tridekanon",
      "cid:11622"
     ],
     [
      "3,5,5-Trimetil-1-heksanol",
      "cid:18938"
     ],
     [
      "4-(2,6,6-trimetil-1-sikloheksen-1-il)-3-Buten-2-on",
      "cid:26955"
     ],
     [
      "6,10,14-Trimetil-2-pentadekanon",
      "cid:10408"
     ],
     [
      "Trimetilamin oksit",
      "cid:1145"
     ],
     [
      "2,4,6-Trimetilfenol",
      "cid:10698"
     ],
     [
      "2,3,6-Trimetilfenol",
      "cid:17016"
     ],
     [
      "Trimetilpirazin",
      "cid:26808"
     ],
     [
      "2,4,6-Trimetilpiridin",
      "cid:7953"
     ],
     [
      "3,3,5-Trimetilsikloheksanol",
      "cid:8298"
     ],
     [
      "3,3,5-Trimetilsikloheksanon",
      "cid:13398"
     ],
     [
      "1,2,3-Trimetoksibenzen",
      "cid:12462"
     ],
     [
      "Tripropilamin",
      "cid:7616"
     ],
     [
      "Tripropionin",
      "cid:8763"
     ],
     [
      "Undekanal",
      "cid:8186"
     ],
     [
      "1-Undekanol",
      "cid:8184"
     ],
     [
      "(+-)-2-Undekanol",
      "cid:15448"
     ],
     [
      "6-Undekanon",
      "cid:13561"
     ],
     [
      "10-Undesen-1-ol",
      "cid:8185"
     ],
     [
      "10-Undesenal",
      "cid:8187"
     ],
     [
      "2-Undesenal",
      "cid:62447"
     ],
     [
      "γ-Valerolakton",
      "cid:7921"
     ],
     [
      "Vanilik asit",
      "cid:8468"
     ],
     [
      "Vanilil alkol",
      "cid:62348"
     ],
     [
      "Vanililmandelik asit",
      "cid:1245"
     ],
     [
      "Veratraldehid",
      "cid:8419"
     ],
     [
      "Veratrol",
      "cid:7043"
     ],
     [
      "Verbenol",
      "cid:61126"
     ],
     [
      "4-Vinilfenol",
      "cid:62453"
     ],
     [
      "4-Vinilguaiakol",
      "cid:332"
     ],
     [
      "(Z)-3-Heksenal",
      "cid:643941"
     ],
     [
      "Zingeron",
      "cid:31211"
     ]
    ]
   },
   {
    "title": "Diğer gıda katkıları",
    "items": [
     [
      "Aflatoksin M1",
      "cid:15558498"
     ],
     [
      "Aflatoksins",
      "cid:14421"
     ],
     [
      "Apramisin",
      "cid:3081545"
     ],
     [
      "β-Asaron",
      "cid:5281758"
     ],
     [
      "Asetik asit 1,7,7-trimetil-bisiklo(2.2.1)hept-2-il ester",
      "cid:6448"
     ],
     [
      "Azaperon",
      "cid:15443"
     ],
     [
      "Azodikarbonamit",
      "cid:5462814"
     ],
     [
      "Benzilideneaseton",
      "cid:637759"
     ],
     [
      "D-Borneol",
      "cid:6552009"
     ],
     [
      "Borneol, (-)-",
      "cid:1201518"
     ],
     [
      "Damasenon",
      "cid:62775"
     ],
     [
      "Dihidrostreptomisin",
      "cid:439369"
     ],
     [
      "Diklazuril",
      "cid:456389"
     ],
     [
      "1,3-Dikloro-2-propanol",
      "cid:7289"
     ],
     [
      "Dimetridazol",
      "cid:3090"
     ],
     [
      "Diminazen",
      "cid:2354"
     ],
     [
      "Disiklanil",
      "cid:3081364"
     ],
     [
      "(2E,4E)-2,4-Heksadien-1-ol",
      "cid:641256"
     ],
     [
      "(E)-2-Pentenal",
      "cid:5364752"
     ],
     [
      "Enrofloksasin",
      "cid:71188"
     ],
     [
      "Etidronik asit",
      "cid:3305"
     ],
     [
      "Febantel",
      "cid:135449328"
     ],
     [
      "Fenbendazol",
      "cid:3334"
     ],
     [
      "3-Fenilprop-2-en-1-ol",
      "cid:308"
     ],
     [
      "Fluazuron",
      "cid:65651"
     ],
     [
      "Flubendazol",
      "cid:35802"
     ],
     [
      "Flumetrin",
      "cid:91702"
     ],
     [
      "Furazolidon",
      "cid:5323714"
     ],
     [
      "Glikol monoetil eter asetat",
      "cid:8095"
     ],
     [
      "Heksabromosiklododekan",
      "cid:33121"
     ],
     [
      "2-Heksenoik asit, (2E)-",
      "cid:5282707"
     ],
     [
      "Hidrosiyonik asit",
      "cid:768"
     ],
     [
      "İmidokarb",
      "cid:21389"
     ],
     [
      "İzononanoik asit",
      "cid:33635"
     ],
     [
      "Karazolol",
      "cid:71739"
     ],
     [
      "Karbadoks",
      "cid:135403805"
     ],
     [
      "Karbamik asit, etil ester",
      "cid:5641"
     ],
     [
      "Klopidol",
      "cid:18087"
     ],
     [
      "Klosantel",
      "cid:42574"
     ],
     [
      "Ksilazin",
      "cid:5707"
     ],
     [
      "Linalool, (+)-",
      "cid:67179"
     ],
     [
      "Linalool, oksit",
      "cid:22310"
     ],
     [
      "Melengestrol asetat",
      "cid:250948"
     ],
     [
      "8-Metilnonanoik asit",
      "cid:111470"
     ],
     [
      "Moksidektin",
      "cid:9832912"
     ],
     [
      "Nitrofurazon",
      "cid:5447130"
     ],
     [
      "Novobiosin",
      "cid:54675769"
     ],
     [
      "Oksfendazol",
      "cid:40854"
     ],
     [
      "9-Oktadesen-1-ol",
      "cid:8927"
     ],
     [
      "9-Oktadesenal, (9Z)-",
      "cid:5364492"
     ],
     [
      "Olakindoks",
      "cid:71905"
     ],
     [
      "Penisilins",
      "cid:2349"
     ],
     [
      "Ronidazol",
      "cid:5094"
     ],
     [
      "Sarafloksasin",
      "cid:56208"
     ],
     [
      "Seftiofur",
      "cid:6328657"
     ],
     [
      "1,2-Sikloheksanedion",
      "cid:13006"
     ],
     [
      "Sikloheksanol, 5-metil-2-(1-metiletenil)-",
      "cid:24585"
     ],
     [
      "1,4-Sineol",
      "cid:10106"
     ],
     [
      "Sterigmatosistin",
      "cid:5280389"
     ],
     [
      "Sülfametazin",
      "cid:5327"
     ],
     [
      "Sülfatiyazol",
      "cid:5340"
     ],
     [
      "Sülfit",
      "cid:1099"
     ],
     [
      "(+-)-Tetramizol",
      "cid:3913"
     ],
     [
      "Tiyamfenikol",
      "cid:27200"
     ],
     [
      "Trenbolon asetat",
      "cid:66359"
     ],
     [
      "Tridekanal",
      "cid:25311"
     ],
     [
      "β-Tujon",
      "cid:91456"
     ],
     [
      "Verbenon, (A+-)-",
      "cid:65724"
     ],
     [
      "(2Z)-2-(Fenilmetilen)heptanal",
      "cid:1712058"
     ],
     [
      "Zeranol",
      "cid:2999413"
     ]
    ]
   },
   {
    "title": "Emülgatörler",
    "items": [
     [
      "Agar",
      "cid:71571511"
     ],
     [
      "Pektin",
      "cid:441476"
     ],
     [
      "Sorbitan monododekanoat",
      "cid:11046239"
     ]
    ]
   },
   {
    "title": "Gıda katkı maddeleri (E kodları)",
    "items": [
     [
      "Aspartam",
      "cid:6992066",
      "E 951"
     ],
     [
      "Betasiyanin",
      "cid:11953901",
      "E 162"
     ],
     [
      "1,2-Dihidrokinazolin-2-on",
      "cid:344381",
      "E 586"
     ],
     [
      "3,3'-Ditiyobis(2-amoniopropanoat)",
      "cid:24798687",
      "E 921"
     ],
     [
      "D-Glisero-D-gulo-heptonik asit, γ-lakton",
      "cid:2723843",
      "E 370"
     ],
     [
      "İnosinik asit",
      "cid:135402036",
      "E 630"
     ],
     [
      "1-İzopropil sitrat",
      "cid:9816081",
      "E 384"
     ],
     [
      "2-İzopropil sitrat",
      "cid:57483158",
      "E 384"
     ],
     [
      "Klorin",
      "cid:24526",
      "E 925"
     ],
     [
      "Lignosülfonik asit",
      "cid:24712",
      "E 565"
     ],
     [
      "L-Sistein",
      "cid:6419722",
      "E 920"
     ],
     [
      "Span(R) 20",
      "cid:16218599",
      "E 493"
     ],
     [
      "Tiyodipropionik asit",
      "cid:8096",
      "E 388"
     ],
     [
      "N-Vinil-2-pirolidon",
      "cid:6917",
      "E 1202"
     ]
    ]
   },
   {
    "title": "Kıvam artırıcı ve stabilizörler",
    "items": [
     [
      "Dekstrin",
      "cid:62698"
     ]
    ]
   },
   {
    "title": "Koruyucular",
    "items": [
     [
      "Bütilparaben",
      "cid:7184"
     ],
     [
      "Dietil pirokarbonat",
      "cid:3051"
     ],
     [
      "Nitrat",
      "cid:943"
     ],
     [
      "Nitrit",
      "cid:946"
     ]
    ]
   },
   {
    "title": "Renklendiriciler",
    "items": [
     [
      "Antosiyanins",
      "cid:145858"
     ],
     [
      "Kinolin ielov",
      "cid:6731"
     ],
     [
      "Solvent red 1",
      "cid:14678"
     ]
    ]
   },
   {
    "title": "Taşıyıcı ve çözücüler",
    "items": [
     [
      "Diasetin",
      "cid:66021"
     ],
     [
      "Dietilen glikol monoetil eter",
      "cid:8146"
     ],
     [
      "Dietilen glikol monopropil eter",
      "cid:81313"
     ],
     [
      "Diizopropil eter",
      "cid:7914"
     ],
     [
      "1,1-Dikloroetan",
      "cid:6365"
     ],
     [
      "Etilen glikol",
      "cid:174"
     ],
     [
      "Gliseril asetat",
      "cid:33510"
     ],
     [
      "2-Nitropropan",
      "cid:398"
     ],
     [
      "Triklorotrifloroetan",
      "cid:6428"
     ]
    ]
   },
   {
    "title": "Tatlandırıcılar",
    "items": [
     [
      "Dulsin",
      "cid:9013"
     ],
     [
      "İzomalt",
      "cid:3034828"
     ],
     [
      "Taumatin",
      "cid:1151816"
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
    "title": "Akarisitler",
    "items": [
     [
      "Asekinosil",
      "cid:93315"
     ],
     [
      "Bifenazat",
      "cid:176879"
     ],
     [
      "Bromopropilat",
      "cid:28936"
     ],
     [
      "Fenazaflor",
      "cid:26597"
     ],
     [
      "Fenson",
      "cid:6636"
     ],
     [
      "Flusikloksuron",
      "cid:86309"
     ],
     [
      "Halfenproks",
      "cid:10140464"
     ],
     [
      "Heksitiyazoks",
      "cid:13218777"
     ],
     [
      "Klofentezin",
      "cid:73670"
     ],
     [
      "Klorobenzilat",
      "cid:10522"
     ],
     [
      "Kloropropilat",
      "cid:22094"
     ],
     [
      "Piraklofos",
      "cid:93460"
     ],
     [
      "Tetrasul",
      "cid:16685"
     ]
    ]
   },
   {
    "title": "Bakterisitler ve antimikrobiyaller",
    "items": [
     [
      "Benzil bromoasetat",
      "cid:62576"
     ],
     [
      "Betoksazin",
      "cid:12040175"
     ],
     [
      "Bis(TRICHLOROMETHYL) SULFONE",
      "cid:62478"
     ],
     [
      "2-Bromo-1-(4-hidroksifenil)etanon",
      "cid:4964"
     ],
     [
      "3-Bromo-1-kloro-5,5-dimetilhidantoin",
      "cid:31335"
     ],
     [
      "1-Bromo-3-kloro-5,5-dimetilhidantoin",
      "cid:61828"
     ],
     [
      "Bromodikloroasetik asit",
      "cid:114809"
     ],
     [
      "Bronopol",
      "cid:2450"
     ],
     [
      "2-Bütil-2,3-dihidrobenzizotiyazol-3-on",
      "cid:9837171"
     ],
     [
      "Diazolidinilurea",
      "cid:62277"
     ],
     [
      "1,2-Dibromo-2,4-disiyanobutan",
      "cid:61948"
     ],
     [
      "2,2-Dibromo-3-nitrilopropionamit",
      "cid:25059"
     ],
     [
      "1,3-Dibromo-5,5-dimetilhidantoin",
      "cid:6479"
     ],
     [
      "Dibromokloroasetik asit",
      "cid:115266"
     ],
     [
      "Dietilen glikol",
      "cid:8117"
     ],
     [
      "Dietilen glikol monometil eter",
      "cid:8134"
     ],
     [
      "Diiyodometil p-tolil sülfon",
      "cid:62738"
     ],
     [
      "4,5-Dikloro-2-n-oktil-4-izotiyazolin-3-on",
      "cid:91688"
     ],
     [
      "1,3-Dikloro-5,5-dimetilhidantoin",
      "cid:8360"
     ],
     [
      "4,4-Dimetil oksazolidin",
      "cid:62010"
     ],
     [
      "N,N-Dimetilsülfamit",
      "cid:134472"
     ],
     [
      "Dimetoksan",
      "cid:13232"
     ],
     [
      "DMDM hidantoin",
      "cid:22947"
     ],
     [
      "2-Feniletil propionat",
      "cid:31225"
     ],
     [
      "Flumekin",
      "cid:3374"
     ],
     [
      "Ftalaldehid",
      "cid:4807"
     ],
     [
      "Guanidin, dodesil-",
      "cid:8204"
     ],
     [
      "Heksahidro-1,3,5-tris(2-hidroksietil)-s-triazin",
      "cid:104556"
     ],
     [
      "Heksaklorofen",
      "cid:3598"
     ],
     [
      "İrgarol",
      "cid:91590"
     ],
     [
      "İyodin",
      "cid:807"
     ],
     [
      "5-Kloro-2-metil-4-izotiyazolin-3-on",
      "cid:33344"
     ],
     [
      "4-Kloro-3-metilfenol",
      "cid:1732"
     ],
     [
      "Klorofen",
      "cid:8425"
     ],
     [
      "Metilen bis(tiyosiyanat)",
      "cid:22772"
     ],
     [
      "2-Metoksietanol",
      "cid:8019"
     ],
     [
      "Nonilfenol",
      "cid:67296"
     ],
     [
      "2-N-oktil-4-izotiyazolin-3-on",
      "cid:33528"
     ],
     [
      "4-tert-Pentilfenol",
      "cid:6643"
     ],
     [
      "Perasetik asit",
      "cid:6585"
     ],
     [
      "Tetraasetiletilenediamin",
      "cid:66347"
     ],
     [
      "2,3,5,6-Tetrakloro-4-(metilsülfonil)piridin",
      "cid:61579"
     ],
     [
      "2,3,4,5-Tetraklorofenol",
      "cid:21013"
     ],
     [
      "Tetrametilolglikoluril",
      "cid:79372"
     ],
     [
      "2-(Tiyosiyanometiltiyo)benzotiyazol",
      "cid:30692"
     ],
     [
      "Tralopiril",
      "cid:183559"
     ],
     [
      "Tribromoasetik asit",
      "cid:6415"
     ],
     [
      "Trietilen glikol",
      "cid:8172"
     ],
     [
      "Trikloroizosiyanürik asit",
      "cid:6909"
     ],
     [
      "Trikloromelamin",
      "cid:24322"
     ],
     [
      "Tris(hidroksimetil)nitrometan",
      "cid:31337"
     ]
    ]
   },
   {
    "title": "Bitki büyüme düzenleyicileri",
    "items": [
     [
      "1-Dekanol",
      "cid:8174"
     ],
     [
      "2,3:4,6-Di-O-izopropiliden-2-keto-L-gulonik asit",
      "cid:65420"
     ],
     [
      "1,4-Dimetilnaftalen",
      "cid:11304"
     ],
     [
      "Disiklopentadien",
      "cid:6492"
     ],
     [
      "Etaselasil",
      "cid:93200"
     ],
     [
      "Flumetralin",
      "cid:62210"
     ],
     [
      "Flurprimidol",
      "cid:73668"
     ],
     [
      "Forklorfenuron",
      "cid:93379"
     ],
     [
      "Klofenset",
      "cid:123627"
     ],
     [
      "Klorflurenol",
      "cid:17169"
     ],
     [
      "(+-)-2-(3-Klorofenoksi)propionik asit",
      "cid:7542"
     ],
     [
      "Klorokolin",
      "cid:13837"
     ],
     [
      "L-Laktik asit",
      "cid:107689"
     ],
     [
      "Merfos",
      "cid:9011"
     ],
     [
      "1-Metilsiklopropen",
      "cid:151080"
     ],
     [
      "1-Naftaleneasetamit",
      "cid:6861"
     ],
     [
      "2-Naftoksiasetik asit",
      "cid:8422"
     ],
     [
      "1-Naphthaleneacetic acid",
      "cid:6862"
     ],
     [
      "Nitrapirin",
      "cid:16004"
     ],
     [
      "Proheksadion",
      "cid:184900"
     ],
     [
      "Prohidrojasmon",
      "cid:20056433"
     ],
     [
      "Siyanamit",
      "cid:9864"
     ],
     [
      "Triapentenol",
      "cid:6437842"
     ],
     [
      "Trineksapak-etil",
      "cid:92421"
     ],
     [
      "Unikonazol",
      "cid:6436604"
     ],
     [
      "Unikonazol P",
      "cid:6436639"
     ],
     [
      "cis-Zeatin",
      "cid:688597"
     ]
    ]
   },
   {
    "title": "Diğer tarım kimyasalları",
    "items": [
     [
      "4-(p-ACETOXYPHENYL)-2-BUTANONE",
      "cid:19137"
     ],
     [
      "Akrinatrin",
      "cid:6436606"
     ],
     [
      "1-Aminosiklopropan-1-karboksilik asit",
      "cid:535"
     ],
     [
      "Anilofos",
      "cid:91687"
     ],
     [
      "Antimisin",
      "cid:14957"
     ],
     [
      "Azafenidin",
      "cid:443029"
     ],
     [
      "Azimsülfuron",
      "cid:86355"
     ],
     [
      "Aziprotrin",
      "cid:3032472"
     ],
     [
      "Benalaksil-M",
      "cid:176648"
     ],
     [
      "Benoksakor",
      "cid:62306"
     ],
     [
      "Bensülfuron",
      "cid:107828"
     ],
     [
      "Bütilen karbonat",
      "cid:107282"
     ],
     [
      "5-Desen-1-ol, (5E)-",
      "cid:5283292"
     ],
     [
      "1,2-Dibromoetan",
      "cid:7839"
     ],
     [
      "Diklormid",
      "cid:37829"
     ],
     [
      "2-(4-(2,4-Diklorofenoksi)fenoksi)propionik asit",
      "cid:38687"
     ],
     [
      "1,2-Dikloropropan",
      "cid:6564"
     ],
     [
      "Dimetil kapramit",
      "cid:26690"
     ],
     [
      "Dimetilvinfos",
      "cid:16769"
     ],
     [
      "1-Dodekanol",
      "cid:8193"
     ],
     [
      "Dodemorf",
      "cid:61899"
     ],
     [
      "8-Dodesenil asetat, (8E)-",
      "cid:5363237"
     ],
     [
      "Dodesil asetat",
      "cid:8205"
     ],
     [
      "(E)-5-Desenil asetat",
      "cid:5363095"
     ],
     [
      "(E)-9-Dodesenil asetat",
      "cid:5363548"
     ],
     [
      "24-Epibrasinolid",
      "cid:443055"
     ],
     [
      "Etiklozat",
      "cid:119653"
     ],
     [
      "Etiprol",
      "cid:9930667"
     ],
     [
      "Fluakripirim",
      "cid:9954185"
     ],
     [
      "Fluindapir",
      "cid:57343740"
     ],
     [
      "Ftalanilik asit",
      "cid:78458"
     ],
     [
      "Ftalid",
      "cid:6885"
     ],
     [
      "Grandizol",
      "cid:169202"
     ],
     [
      "11-Heksadesenil asetat, (11Z)-",
      "cid:5364711"
     ],
     [
      "Hekzan",
      "cid:8058"
     ],
     [
      "2'-Hidroksiasetofenon",
      "cid:8375"
     ],
     [
      "4-Hidroksibenzoik asit",
      "cid:135"
     ],
     [
      "İyodosülfuron",
      "cid:11496886"
     ],
     [
      "İzofenfos-metil",
      "cid:127394"
     ],
     [
      "İzoksadifen-etil",
      "cid:6451155"
     ],
     [
      "İzoprokarb",
      "cid:17517"
     ],
     [
      "Kaptafol",
      "cid:17038"
     ],
     [
      "Karanjin",
      "cid:100633"
     ],
     [
      "Karbetamit",
      "cid:152031"
     ],
     [
      "Karvon, (+-)-",
      "cid:7439"
     ],
     [
      "Klokintoset-meksil",
      "cid:93528"
     ],
     [
      "Klorbensid",
      "cid:7639"
     ],
     [
      "1-Lauril-2-pirolidon",
      "cid:62459"
     ],
     [
      "Mefenpir-dietil",
      "cid:10937610"
     ],
     [
      "2-Merkaptobenzotiyazol",
      "cid:697993"
     ],
     [
      "Mesülfenfos",
      "cid:19577"
     ],
     [
      "Metil dekanoat",
      "cid:8050"
     ],
     [
      "Metil oktanoat",
      "cid:8091"
     ],
     [
      "3-Metil-3-buten-1-ol",
      "cid:12988"
     ],
     [
      "2-Metil-3-buten-2-ol",
      "cid:8257"
     ],
     [
      "2-Metil-6-metilen-2,7-oktadien-4-ol",
      "cid:85734"
     ],
     [
      "2-Metil-6-metilen-7-okten-4-ol",
      "cid:85712"
     ],
     [
      "1-Metilpirolidin",
      "cid:8454"
     ],
     [
      "2-Metoksi-1-propanol",
      "cid:14846"
     ],
     [
      "2-Metoksipropan-2-ol",
      "cid:10887827"
     ],
     [
      "Miristoleil alkol",
      "cid:5364712"
     ],
     [
      "Nerolidol",
      "cid:5284507"
     ],
     [
      "4-Nitro-3-trifluorometilfenol",
      "cid:6931"
     ],
     [
      "Oksimatrin",
      "cid:24864132"
     ],
     [
      "N-Oktilpirolidon",
      "cid:3033871"
     ],
     [
      "Ozon",
      "cid:24823"
     ],
     [
      "Pirimidifen",
      "cid:6451139"
     ],
     [
      "Propafos",
      "cid:23717"
     ],
     [
      "Propizoklor",
      "cid:167454"
     ],
     [
      "1-Tetradekanol",
      "cid:8209"
     ],
     [
      "7-Tetradesenal, (7Z)-",
      "cid:5364468"
     ],
     [
      "Trifloksisülfuron",
      "cid:9955886"
     ],
     [
      "2,3,6-Triklorobenzoik asit",
      "cid:5759"
     ],
     [
      "Trimedlur",
      "cid:546164"
     ],
     [
      "2,2,4-Trimetil-1,3-pentanediol diizobutirat",
      "cid:23284"
     ],
     [
      "Virelur",
      "cid:5283305"
     ],
     [
      "(Z)-7-Dodesenil asetat",
      "cid:5363527"
     ],
     [
      "(Z)-9-Heksadesenal",
      "cid:5364643"
     ],
     [
      "(Z)-9-Tetradesenil asetat",
      "cid:5364714"
     ]
    ]
   },
   {
    "title": "Fungisitler (genişletilmiş)",
    "items": [
     [
      "Ametoktradin",
      "cid:15604010"
     ],
     [
      "2-Aminobenzimidazol",
      "cid:13624"
     ],
     [
      "Amisulbrom",
      "cid:10238657"
     ],
     [
      "Ampropilfos",
      "cid:178368"
     ],
     [
      "Azakonazol",
      "cid:43233"
     ],
     [
      "Benalaksil",
      "cid:51369"
     ],
     [
      "Benodanil",
      "cid:27195"
     ],
     [
      "Bentaluron",
      "cid:4408229"
     ],
     [
      "Bentiyavalikarb",
      "cid:20593234"
     ],
     [
      "Bentiyavalikarb izopropil",
      "cid:53297381"
     ],
     [
      "Biksafen",
      "cid:11434448"
     ],
     [
      "Blasticidin S",
      "cid:170012"
     ],
     [
      "Bromukonazol",
      "cid:3444"
     ],
     [
      "Bupirimat",
      "cid:38884"
     ],
     [
      "sec-Bütilamin",
      "cid:24874"
     ],
     [
      "Debakarb",
      "cid:62208"
     ],
     [
      "(-)-Diaseton-2-keto-L-gulonik asit monohidrat",
      "cid:72085"
     ],
     [
      "3-(difluorometil)-1-Metil-1H-pirazol-4-karboksilik asit",
      "cid:18983008"
     ],
     [
      "Diklobutrazol",
      "cid:53309"
     ],
     [
      "2,6-Dimetil-4-dodesilmorfolin",
      "cid:3014032"
     ],
     [
      "N-(γ-Dimetilaminopropil)tiyokarbamik asit S-etil ester",
      "cid:29697"
     ],
     [
      "Dimetirimol",
      "cid:135424353"
     ],
     [
      "Dimetomorf",
      "cid:86298"
     ],
     [
      "Dimoksistrobin",
      "cid:10936292"
     ],
     [
      "Dinikonazol-M",
      "cid:6440728"
     ],
     [
      "Dinobuton",
      "cid:13783"
     ],
     [
      "Ditalimfos",
      "cid:21207"
     ],
     [
      "Drazoksolon",
      "cid:21929"
     ],
     [
      "(2E)-2-Metoksiimino-N-metil-2-(2-fenoksifenil)asetamit",
      "cid:5483872"
     ],
     [
      "Eineks 234-260-3",
      "cid:65174"
     ],
     [
      "Epoksikonazol",
      "cid:107901"
     ],
     [
      "Etaboksam",
      "cid:11174640"
     ],
     [
      "Etakonazol",
      "cid:91673"
     ],
     [
      "Etil heksanoat",
      "cid:31265"
     ],
     [
      "Etilen bistiyuram monosülfid",
      "cid:36603"
     ],
     [
      "Etilenetiyurea",
      "cid:2723650"
     ],
     [
      "2-Etilheksanoik asit",
      "cid:8697"
     ],
     [
      "Etirimol",
      "cid:135424354"
     ],
     [
      "Etridiazol",
      "cid:17432"
     ],
     [
      "Fenbukonazol",
      "cid:86138"
     ],
     [
      "Fenfuram",
      "cid:90590"
     ],
     [
      "Fenheksamid",
      "cid:213031"
     ],
     [
      "Fenpiklonil",
      "cid:91724"
     ],
     [
      "Fenpirazamin",
      "cid:11493665"
     ],
     [
      "Fenpropidin",
      "cid:91694"
     ],
     [
      "Flukinkonazol",
      "cid:86417"
     ],
     [
      "Fluksapiroksad",
      "cid:16095400"
     ],
     [
      "Fluoksastrobin",
      "cid:11048796"
     ],
     [
      "Flusülfamit",
      "cid:86268"
     ],
     [
      "Flutianil",
      "cid:44151818"
     ],
     [
      "Flutolanil",
      "cid:47898"
     ],
     [
      "Flutriafol",
      "cid:91727"
     ],
     [
      "Furalaksil",
      "cid:42504"
     ],
     [
      "Furkonazol",
      "cid:188694"
     ],
     [
      "Furmesikloks",
      "cid:43359"
     ],
     [
      "Himeksazol",
      "cid:24781"
     ],
     [
      "İmazalil",
      "cid:37175"
     ],
     [
      "İmibenkonazol",
      "cid:93483"
     ],
     [
      "İnpirfluksam",
      "cid:70652048"
     ],
     [
      "İpflufenokin",
      "cid:68289416"
     ],
     [
      "İpkonazol",
      "cid:86211"
     ],
     [
      "İprobenfos",
      "cid:33294"
     ],
     [
      "İsavukonazol",
      "cid:6918485"
     ],
     [
      "İzofetamid",
      "cid:71657865"
     ],
     [
      "İzoflusipram",
      "cid:66553206"
     ],
     [
      "İzopirazam",
      "cid:25271089"
     ],
     [
      "İzoprotiyolan",
      "cid:39681"
     ],
     [
      "İzotianil",
      "cid:9796266"
     ],
     [
      "Karboksin",
      "cid:21307"
     ],
     [
      "Kinoksifen",
      "cid:3391107"
     ],
     [
      "Kinometiyonat",
      "cid:17109"
     ],
     [
      "Klobentiyazon",
      "cid:173964"
     ],
     [
      "Kloroneb",
      "cid:17581"
     ],
     [
      "Klozolinat",
      "cid:51574"
     ],
     [
      "Kresoksim-metil",
      "cid:6112114"
     ],
     [
      "Mandestrobin",
      "cid:10935908"
     ],
     [
      "Mandipropamid",
      "cid:11292824"
     ],
     [
      "Mefentriflukonazol",
      "cid:71230671"
     ],
     [
      "Mepanipirim",
      "cid:86296"
     ],
     [
      "Mepronil",
      "cid:41632"
     ],
     [
      "Meptildinokap",
      "cid:5284389"
     ],
     [
      "Metfuroksam",
      "cid:34313"
     ],
     [
      "2-(Metiltiyo)benzotiyazol",
      "cid:11989"
     ],
     [
      "Metkonazol",
      "cid:86210"
     ],
     [
      "Metrafenon",
      "cid:6451057"
     ],
     [
      "Metsülfovaks",
      "cid:88916"
     ],
     [
      "4-Nitrofenol",
      "cid:980"
     ],
     [
      "Nuarimol",
      "cid:91683"
     ],
     [
      "Ofuraz",
      "cid:42850"
     ],
     [
      "Oksadiksil",
      "cid:53735"
     ],
     [
      "Oksatiyapiprolin",
      "cid:56945145"
     ],
     [
      "Oksikarboksin",
      "cid:21330"
     ],
     [
      "Okspokonazol",
      "cid:11348992"
     ],
     [
      "Orisastrobin",
      "cid:11486133"
     ],
     [
      "Parinol",
      "cid:28768"
     ],
     [
      "Pefurazoat",
      "cid:93532"
     ],
     [
      "Penflufen",
      "cid:11674113"
     ],
     [
      "Penkonazol",
      "cid:91693"
     ],
     [
      "Pentiyopirad",
      "cid:11388558"
     ],
     [
      "Pikoksistrobin",
      "cid:11285653"
     ],
     [
      "Piperalin",
      "cid:18996"
     ],
     [
      "Piraklostrobin",
      "cid:6422843"
     ],
     [
      "Pirifenoks",
      "cid:55790"
     ],
     [
      "Piriofenon",
      "cid:23082663"
     ],
     [
      "Pirokilon",
      "cid:91665"
     ],
     [
      "Polioksins",
      "cid:3084093"
     ],
     [
      "Probenazol",
      "cid:91587"
     ],
     [
      "Prokinazid",
      "cid:11057771"
     ],
     [
      "Prokloraz",
      "cid:73665"
     ],
     [
      "Prosimidon",
      "cid:36242"
     ],
     [
      "(R)-Metalaksil",
      "cid:11150163"
     ],
     [
      "Ravukonazol",
      "cid:467825"
     ],
     [
      "Sedaksan",
      "cid:11688533"
     ],
     [
      "Siltiyofam",
      "cid:9881821"
     ],
     [
      "Simekonazol",
      "cid:10085783"
     ],
     [
      "Simoksanil",
      "cid:5364079"
     ],
     [
      "Siprodinil",
      "cid:86367"
     ],
     [
      "Spiroksamin",
      "cid:86160"
     ],
     [
      "Tebukonazol",
      "cid:86102"
     ],
     [
      "1,2,4,5-Tetrakloro-3-nitrobenzen",
      "cid:8330"
     ],
     [
      "Tetrakonazol",
      "cid:80277"
     ],
     [
      "Tiadinil",
      "cid:2804318"
     ],
     [
      "Tiyofanat",
      "cid:3032792"
     ],
     [
      "Tolklofos-metil",
      "cid:91664"
     ],
     [
      "Triadimenol",
      "cid:41368"
     ],
     [
      "Triazbutil",
      "cid:27760"
     ],
     [
      "Triazoksid",
      "cid:93422"
     ],
     [
      "Tridemorf",
      "cid:32518"
     ],
     [
      "Trifloksistrobin",
      "cid:11664966"
     ],
     [
      "Triflumizol",
      "cid:91699"
     ],
     [
      "Triforin",
      "cid:33565"
     ],
     [
      "2,4,5-Triklorofenol",
      "cid:7271"
     ],
     [
      "1,3,5-Trioksan",
      "cid:8081"
     ],
     [
      "Trisiklazol",
      "cid:39040"
     ],
     [
      "Tritikonazol",
      "cid:6537961"
     ],
     [
      "Validamisin A",
      "cid:443629"
     ],
     [
      "Valifenalat",
      "cid:11338509"
     ],
     [
      "Vinklozolin",
      "cid:39676"
     ],
     [
      "Zoksamit",
      "cid:122087"
     ]
    ]
   },
   {
    "title": "Herbisitler (genişletilmiş) (A–K)",
    "items": [
     [
      "Aloksidim",
      "cid:135571111"
     ],
     [
      "Ametrin",
      "cid:13263"
     ],
     [
      "Amidosülfuron",
      "cid:91777"
     ],
     [
      "Amikarbazon",
      "cid:153920"
     ],
     [
      "Aminosiklopiraklor",
      "cid:17747875"
     ],
     [
      "(+-)-Ansimidol",
      "cid:25572"
     ],
     [
      "Atraton",
      "cid:15359"
     ],
     [
      "Barban",
      "cid:7551"
     ],
     [
      "Beflubutamid",
      "cid:6451159"
     ],
     [
      "Benazolin",
      "cid:19662"
     ],
     [
      "Benfuresat",
      "cid:3034378"
     ],
     [
      "Bensülfuron-metil",
      "cid:54960"
     ],
     [
      "Benzobisiklon",
      "cid:11236201"
     ],
     [
      "Benzoilprop",
      "cid:90756"
     ],
     [
      "2-(2-benzotiyazoliloksi)-N-Metil-N-fenilasetamit",
      "cid:91716"
     ],
     [
      "Benztiyazuron",
      "cid:16007"
     ],
     [
      "Bikslozon",
      "cid:15056663"
     ],
     [
      "N,N-Bis(3-aminopropil)metilamin",
      "cid:7777"
     ],
     [
      "Bisiklopiron",
      "cid:11188745"
     ],
     [
      "Bispiribak",
      "cid:443031"
     ],
     [
      "Bromofenoksim",
      "cid:86287521"
     ],
     [
      "Bromoksinil oktanoat",
      "cid:15533"
     ],
     [
      "Butoksietanol ester 2,4-diklorofenoksiasetik asit",
      "cid:16002"
     ],
     [
      "Bütafenasil",
      "cid:11826859"
     ],
     [
      "Bütamifos",
      "cid:37419"
     ],
     [
      "Bütilat",
      "cid:16181"
     ],
     [
      "2,4-D izopropil ester",
      "cid:7173"
     ],
     [
      "2,4-D n-bütil ester",
      "cid:7206"
     ],
     [
      "2,4-D, butoksipropil ester",
      "cid:15997"
     ],
     [
      "2,4-D, propilen glikol bütil eter ester",
      "cid:14840"
     ],
     [
      "Deetilatrazin",
      "cid:22563"
     ],
     [
      "Deizopropilatrazin",
      "cid:13878"
     ],
     [
      "Desmedifam",
      "cid:24743"
     ],
     [
      "Desmetrin",
      "cid:13904"
     ],
     [
      "Di-alat",
      "cid:5284376"
     ],
     [
      "3,5-Dibromo-4-hidroksibenzoik asit",
      "cid:76857"
     ],
     [
      "Dietatil",
      "cid:91627"
     ],
     [
      "Dietatil-etil",
      "cid:38090"
     ],
     [
      "Difenamid",
      "cid:13728"
     ],
     [
      "Difenoksuron",
      "cid:26576"
     ],
     [
      "Difenzokuat",
      "cid:39425"
     ],
     [
      "Diflufenzopir",
      "cid:6125184"
     ],
     [
      "Diklofop-metil",
      "cid:39985"
     ],
     [
      "Diklormat",
      "cid:16072"
     ],
     [
      "2,6-Diklorobenzamit",
      "cid:16183"
     ],
     [
      "Diklorofen",
      "cid:3037"
     ],
     [
      "1,3-Dikloropropen",
      "cid:24883"
     ],
     [
      "Diklorprop-P",
      "cid:119435"
     ],
     [
      "Diklosulam",
      "cid:3081304"
     ],
     [
      "Dikuat",
      "cid:6795"
     ],
     [
      "Dimefuron",
      "cid:91612"
     ],
     [
      "Dimeksano",
      "cid:15115"
     ],
     [
      "Dimepiperat",
      "cid:91679"
     ],
     [
      "Dimetaklor",
      "cid:39722"
     ],
     [
      "Dimetenamid-P",
      "cid:13633097"
     ],
     [
      "Dimetipin",
      "cid:41385"
     ],
     [
      "Dinitramin",
      "cid:34468"
     ],
     [
      "Dipropetrin",
      "cid:20105"
     ],
     [
      "Endotal",
      "cid:168842"
     ],
     [
      "Erbon",
      "cid:8686"
     ],
     [
      "Esprokarb",
      "cid:91740"
     ],
     [
      "Etalfluralin",
      "cid:41381"
     ],
     [
      "Etametsülfuron-metil",
      "cid:91756"
     ],
     [
      "Etefon",
      "cid:27982"
     ],
     [
      "Etidimuron",
      "cid:91596"
     ],
     [
      "2-Etilheksil (2,4-diklorofenoksi)asetat",
      "cid:61286"
     ],
     [
      "Etoksisülfuron",
      "cid:3623881"
     ],
     [
      "Fenkinotrion",
      "cid:71463595"
     ],
     [
      "Fenmedifam",
      "cid:24744"
     ],
     [
      "Fenoksaprop",
      "cid:86134"
     ],
     [
      "Fenoksaprop P",
      "cid:11949285"
     ],
     [
      "Fenoksaprop-etil",
      "cid:47938"
     ],
     [
      "Fenoksaprop-P-etil",
      "cid:91707"
     ],
     [
      "Fentrazamit",
      "cid:3081363"
     ],
     [
      "Fenuron",
      "cid:7560"
     ],
     [
      "Flamprop",
      "cid:42807"
     ],
     [
      "Flamprop-M",
      "cid:5748526"
     ],
     [
      "Flazasülfuron",
      "cid:93539"
     ],
     [
      "Florasulam",
      "cid:11700495"
     ],
     [
      "Fluazifop",
      "cid:91701"
     ],
     [
      "Fluazifop-bütil",
      "cid:50897"
     ],
     [
      "Fluazifop-P",
      "cid:91733"
     ],
     [
      "Fluazifop-p-bütil",
      "cid:3033674"
     ],
     [
      "Fluazolat",
      "cid:3083545"
     ],
     [
      "Flufenpir-etil",
      "cid:3083546"
     ],
     [
      "Flukloralin",
      "cid:36392"
     ],
     [
      "Flumetsulam",
      "cid:91759"
     ],
     [
      "Flumiklorak",
      "cid:92414"
     ],
     [
      "Flumiklorak-pentil",
      "cid:443048"
     ],
     [
      "Flumioksazin",
      "cid:92425"
     ],
     [
      "Fluorodifen",
      "cid:27295"
     ],
     [
      "Fluoroglikofen",
      "cid:92395"
     ],
     [
      "Flupirsülfuron-metil",
      "cid:170354"
     ],
     [
      "Flupoksam",
      "cid:86353"
     ],
     [
      "Flurenol",
      "cid:10087"
     ],
     [
      "Fluridon",
      "cid:43079"
     ],
     [
      "Flurokloridon",
      "cid:91677"
     ],
     [
      "Fluroksipir-meptil",
      "cid:54745"
     ],
     [
      "Flurtamon",
      "cid:91755"
     ],
     [
      "Flutiyaset-metil",
      "cid:93542"
     ],
     [
      "Fomesafen",
      "cid:51556"
     ],
     [
      "Foramsülfuron",
      "cid:11419598"
     ],
     [
      "Fosamin",
      "cid:33257"
     ],
     [
      "Glifozin",
      "cid:17112"
     ],
     [
      "Halauksifen",
      "cid:25181547"
     ],
     [
      "Halauksifen-metil",
      "cid:16656802"
     ],
     [
      "Haloksifop",
      "cid:50895"
     ],
     [
      "Haloksifop-metil",
      "cid:50896"
     ],
     [
      "Haloksifop-P",
      "cid:448979"
     ],
     [
      "Halosülfuron-metil",
      "cid:91763"
     ],
     [
      "2-Hidroksiatrazin",
      "cid:135398733"
     ],
     [
      "İmazamoks",
      "cid:86137"
     ],
     [
      "İmazetapir",
      "cid:54740"
     ],
     [
      "İmazosülfuron",
      "cid:92433"
     ],
     [
      "İndanofan",
      "cid:11046097"
     ],
     [
      "İndaziflam",
      "cid:44146693"
     ],
     [
      "İsuron",
      "cid:41648"
     ],
     [
      "İzokarbamid",
      "cid:35699"
     ],
     [
      "İzoksaflutol",
      "cid:84098"
     ],
     [
      "İzopropalin",
      "cid:36606"
     ],
     [
      "4-İzopropilanilin",
      "cid:7464"
     ],
     [
      "Kafenstrol",
      "cid:195429"
     ],
     [
      "Karbutilat",
      "cid:312440"
     ],
     [
      "Karfentrazon-etil",
      "cid:86222"
     ],
     [
      "Kinoklamin",
      "cid:17748"
     ]
    ]
   },
   {
    "title": "Herbisitler (genişletilmiş) (K–U)",
    "items": [
     [
      "Kizalofop",
      "cid:178795"
     ],
     [
      "Kizalofop-etil",
      "cid:53518"
     ],
     [
      "Kizalofop-P",
      "cid:5484172"
     ],
     [
      "Kizalofop-p-etil",
      "cid:1617113"
     ],
     [
      "Kizalofop-P-tefuril",
      "cid:14601092"
     ],
     [
      "Klodinafop",
      "cid:5483847"
     ],
     [
      "Klodinafop-propargil",
      "cid:92431"
     ],
     [
      "Klometoksifen",
      "cid:36250"
     ],
     [
      "Kloransulam-metil",
      "cid:86453"
     ],
     [
      "Klorbromuron",
      "cid:25912"
     ],
     [
      "Klorbufam",
      "cid:16073"
     ],
     [
      "Klorfenprop",
      "cid:26694"
     ],
     [
      "Klorflurenol metil",
      "cid:17334"
     ],
     [
      "Kloridazon",
      "cid:15546"
     ],
     [
      "Klorimuron",
      "cid:91762"
     ],
     [
      "Klorimuron-etil",
      "cid:56160"
     ],
     [
      "Leguram",
      "cid:27689"
     ],
     [
      "Mefluidid",
      "cid:40896"
     ],
     [
      "Mekoprop-P",
      "cid:185588"
     ],
     [
      "Mepikuat",
      "cid:18743"
     ],
     [
      "Mesosülfuron",
      "cid:11520759"
     ],
     [
      "Mesosülfuron-metil",
      "cid:11409499"
     ],
     [
      "Metabenztiyazuron",
      "cid:29216"
     ],
     [
      "Metamifop",
      "cid:11636326"
     ],
     [
      "Metazaklor",
      "cid:49384"
     ],
     [
      "Metobenzuron",
      "cid:14152665"
     ],
     [
      "Metobromuron",
      "cid:18290"
     ],
     [
      "Metoksuron",
      "cid:29863"
     ],
     [
      "S-Metolaklor",
      "cid:11140605"
     ],
     [
      "Metoprotrin",
      "cid:13290"
     ],
     [
      "Metosulam",
      "cid:86422"
     ],
     [
      "Molinat",
      "cid:16653"
     ],
     [
      "Monalid",
      "cid:23715"
     ],
     [
      "Monometildiuron",
      "cid:19113"
     ],
     [
      "Monuron",
      "cid:8800"
     ],
     [
      "Napropamit",
      "cid:27189"
     ],
     [
      "Naptalam",
      "cid:8594"
     ],
     [
      "Neburon",
      "cid:11145"
     ],
     [
      "Nikosülfuron",
      "cid:73281"
     ],
     [
      "Nitralin",
      "cid:20848"
     ],
     [
      "Norflurazon",
      "cid:33775"
     ],
     [
      "Oksadiargil",
      "cid:94498"
     ],
     [
      "Oksasülfuron",
      "cid:86443"
     ],
     [
      "Orbenkarb",
      "cid:36867"
     ],
     [
      "Ortosülfamuron",
      "cid:11091168"
     ],
     [
      "Oxadiazon",
      "cid:29732"
     ],
     [
      "Parakuat",
      "cid:15939"
     ],
     [
      "Pebulat",
      "cid:14215"
     ],
     [
      "Penoksulam",
      "cid:11784975"
     ],
     [
      "Pentanoklor",
      "cid:16826"
     ],
     [
      "Pentoksazon",
      "cid:11714234"
     ],
     [
      "Perfluidon",
      "cid:37869"
     ],
     [
      "Petoksamid",
      "cid:6450826"
     ],
     [
      "Pikolinafen",
      "cid:3294375"
     ],
     [
      "Pinoksaden",
      "cid:210326"
     ],
     [
      "Piraflufen-etil",
      "cid:182951"
     ],
     [
      "Pirasülfotol",
      "cid:11693711"
     ],
     [
      "Pirazoksifen",
      "cid:92383"
     ],
     [
      "Piridafol",
      "cid:92316"
     ],
     [
      "Piridat",
      "cid:41463"
     ],
     [
      "Piriftalid",
      "cid:9948894"
     ],
     [
      "Pirimisülfan",
      "cid:11407474"
     ],
     [
      "Piroksasülfon",
      "cid:11556910"
     ],
     [
      "Piroksulam",
      "cid:11571555"
     ],
     [
      "Pretilaklor",
      "cid:91644"
     ],
     [
      "Primisülfuron",
      "cid:91774"
     ],
     [
      "Primisülfuron-metil",
      "cid:101525"
     ],
     [
      "Prodiamin",
      "cid:34469"
     ],
     [
      "Profam",
      "cid:24685"
     ],
     [
      "Profoksidim",
      "cid:135565117"
     ],
     [
      "Prometrin",
      "cid:4929"
     ],
     [
      "Propakizafop",
      "cid:16213016"
     ],
     [
      "Propazin",
      "cid:4937"
     ],
     [
      "Propirisülfuron",
      "cid:11990852"
     ],
     [
      "Propizamit",
      "cid:32154"
     ],
     [
      "Prosülfokarb",
      "cid:62020"
     ],
     [
      "Prosülfuron",
      "cid:91751"
     ],
     [
      "(R,S)-2-(2,4-Dikloro-m-toliloksi)propionanilid",
      "cid:93482"
     ],
     [
      "Rimsülfuron",
      "cid:91779"
     ],
     [
      "Saflufenasil",
      "cid:11571392"
     ],
     [
      "Sebutilazin",
      "cid:23712"
     ],
     [
      "Sekbumeton",
      "cid:33443"
     ],
     [
      "Setoksidim",
      "cid:135491830"
     ],
     [
      "Siduron",
      "cid:16116"
     ],
     [
      "Sihalofop",
      "cid:15118048"
     ],
     [
      "Sihalofop-bütil",
      "cid:180089"
     ],
     [
      "Siklanilid",
      "cid:11097730"
     ],
     [
      "Sikloat",
      "cid:14337"
     ],
     [
      "Sikloksidim",
      "cid:135499147"
     ],
     [
      "Sikluron",
      "cid:16554"
     ],
     [
      "Simeton",
      "cid:12654"
     ],
     [
      "Sinmetilin",
      "cid:91745"
     ],
     [
      "Sinosülfuron",
      "cid:92420"
     ],
     [
      "Siprazin",
      "cid:24738"
     ],
     [
      "Sulkotrion",
      "cid:91760"
     ],
     [
      "Sülfalat",
      "cid:7216"
     ],
     [
      "Sülfentrazon",
      "cid:86369"
     ],
     [
      "Sülfosülfuron",
      "cid:86426"
     ],
     [
      "Tebutam",
      "cid:92299"
     ],
     [
      "Tembotrion",
      "cid:11556911"
     ],
     [
      "Tepraloksidim",
      "cid:135585373"
     ],
     [
      "Terbasil",
      "cid:22188"
     ],
     [
      "Terbukarb",
      "cid:15967"
     ],
     [
      "Terbumeton",
      "cid:36584"
     ],
     [
      "Terbutrin",
      "cid:13450"
     ],
     [
      "Tidiazuron",
      "cid:40087"
     ],
     [
      "Tifensülfuron metil",
      "cid:73674"
     ],
     [
      "Tiokarbazil",
      "cid:37523"
     ],
     [
      "Tiyazafluron",
      "cid:32921"
     ],
     [
      "Tiyazopir",
      "cid:91776"
     ],
     [
      "Tiyenkarbazon-metil",
      "cid:11205153"
     ],
     [
      "Tolpiralat",
      "cid:44473182"
     ],
     [
      "Topramezon",
      "cid:11302979"
     ],
     [
      "Tralkoksidim",
      "cid:135492483"
     ],
     [
      "Triasülfuron",
      "cid:73282"
     ],
     [
      "Tribenuron",
      "cid:91772"
     ],
     [
      "Tribufos",
      "cid:5125"
     ],
     [
      "Tridifan",
      "cid:73669"
     ],
     [
      "Trietazin",
      "cid:15951"
     ],
     [
      "Triflusülfuron",
      "cid:86416"
     ],
     [
      "Triflusülfuron-metil",
      "cid:92434"
     ],
     [
      "Triklopir-butotil",
      "cid:47455"
     ],
     [
      "Tritosülfuron",
      "cid:11657899"
     ],
     [
      "Urea, (3,4-diklorofenil)-",
      "cid:16854"
     ]
    ]
   },
   {
    "title": "İnsektisitler (genişletilmiş)",
    "items": [
     [
      "Afidopiropen",
      "cid:54589430"
     ],
     [
      "Alanikarb",
      "cid:9576091"
     ],
     [
      "Aldikarb",
      "cid:9570071"
     ],
     [
      "Aldikarb [ISO]",
      "cid:2086"
     ],
     [
      "Aldikarb sülfon",
      "cid:15438"
     ],
     [
      "Aldoksikarb",
      "cid:9570093"
     ],
     [
      "Aminokarb",
      "cid:16247"
     ],
     [
      "Aramit",
      "cid:8809"
     ],
     [
      "Benfurakarb",
      "cid:54886"
     ],
     [
      "Bensultap",
      "cid:87176"
     ],
     [
      "Bifentrin",
      "cid:6442842"
     ],
     [
      "S-Bioaletrin",
      "cid:62829"
     ],
     [
      "Bioresmetrin",
      "cid:162381"
     ],
     [
      "Bromin",
      "cid:24408"
     ],
     [
      "Bromofos",
      "cid:16422"
     ],
     [
      "Bromofos-etil",
      "cid:20965"
     ],
     [
      "Bromosiklen",
      "cid:15583"
     ],
     [
      "Butokarboksim",
      "cid:36879"
     ],
     [
      "Butoksikarboksim",
      "cid:61938"
     ],
     [
      "Butopironoksil",
      "cid:10760"
     ],
     [
      "Demeton-S-metil",
      "cid:13526"
     ],
     [
      "Diafentiyuron",
      "cid:3034380"
     ],
     [
      "Dialifor",
      "cid:25146"
     ],
     [
      "Diamidafos",
      "cid:15643"
     ],
     [
      "Diazokson",
      "cid:13754"
     ],
     [
      "Dienoklor",
      "cid:16686"
     ],
     [
      "Diklofentiyon",
      "cid:7328"
     ],
     [
      "Dikrotofos",
      "cid:5371560"
     ],
     [
      "Dimefoks",
      "cid:8264"
     ],
     [
      "Dioksakarb",
      "cid:23421"
     ],
     [
      "Dipropil izosinkomeronat",
      "cid:8693"
     ],
     [
      "8-Dodesen-1-ol, 1-asetat, (8Z)-",
      "cid:5363377"
     ],
     [
      "9-Dodesenil asetat, (9Z)-",
      "cid:5363405"
     ],
     [
      "Endosülfan sülfat",
      "cid:13940"
     ],
     [
      "Esfenvalerat",
      "cid:10342051"
     ],
     [
      "Etiyofenkarb",
      "cid:34766"
     ],
     [
      "Etoat-metil",
      "cid:8297"
     ],
     [
      "Etoksazol",
      "cid:153974"
     ],
     [
      "Etrimfos",
      "cid:37995"
     ],
     [
      "Famfur",
      "cid:5859"
     ],
     [
      "Fenazakin",
      "cid:86356"
     ],
     [
      "Fenklorfos",
      "cid:9298"
     ],
     [
      "3-Fenoksibenzil alkol",
      "cid:26295"
     ],
     [
      "3-Fenoksibenzoik asit",
      "cid:19539"
     ],
     [
      "Fenotiyokarb",
      "cid:44178"
     ],
     [
      "Fenpiroksimat",
      "cid:9576412"
     ],
     [
      "Fenpropatrin",
      "cid:47326"
     ],
     [
      "Fensülfotiyon",
      "cid:8292"
     ],
     [
      "Fentoat",
      "cid:17435"
     ],
     [
      "Flonikamid",
      "cid:9834513"
     ],
     [
      "Flubendiamit",
      "cid:11193251"
     ],
     [
      "Fluensülfon",
      "cid:11534927"
     ],
     [
      "Flufenoksuron",
      "cid:91766"
     ],
     [
      "Flupiradifuron",
      "cid:16752772"
     ],
     [
      "Flusitrinat",
      "cid:50980"
     ],
     [
      "Fluvalinat",
      "cid:50516"
     ],
     [
      "Formetanat",
      "cid:31099"
     ],
     [
      "Formotiyon",
      "cid:17345"
     ],
     [
      "Furatiyokarb",
      "cid:47759"
     ],
     [
      "Halofenozid",
      "cid:114994"
     ],
     [
      "11-Heksadesenal, (11Z)-",
      "cid:5364495"
     ],
     [
      "Heksaflumuron",
      "cid:91741"
     ],
     [
      "Hekzaklorosiklohekzan",
      "cid:727"
     ],
     [
      "Heptenofos",
      "cid:62773"
     ],
     [
      "Hidrametilnon",
      "cid:49901"
     ],
     [
      "3-Hidroksibenzaldehid",
      "cid:101"
     ],
     [
      "Hidropren",
      "cid:5372477"
     ],
     [
      "İkaridin",
      "cid:125098"
     ],
     [
      "İmiprotrin",
      "cid:123622"
     ],
     [
      "İndoksakarb",
      "cid:107720"
     ],
     [
      "İsazofos",
      "cid:39223"
     ],
     [
      "İyodofenfos",
      "cid:28935"
     ],
     [
      "İzofenfos",
      "cid:32872"
     ],
     [
      "İzoksatiyon",
      "cid:29307"
     ],
     [
      "İzolan",
      "cid:8393"
     ],
     [
      "2-İzopropil-6-metil-4-pirimidinol",
      "cid:135444498"
     ],
     [
      "Kartap",
      "cid:27159"
     ],
     [
      "Kelevan",
      "cid:20226"
     ],
     [
      "Kinalfos",
      "cid:26124"
     ],
     [
      "Kinopren",
      "cid:6434236"
     ],
     [
      "Klorantraniliprol",
      "cid:11271640"
     ],
     [
      "Klordan",
      "cid:11954021"
     ],
     [
      "Klorfenson",
      "cid:6635"
     ],
     [
      "Klorfluazuron",
      "cid:91708"
     ],
     [
      "Klormefos",
      "cid:32739"
     ],
     [
      "Klorpirifos-metil",
      "cid:21803"
     ],
     [
      "Klortiyofos I",
      "cid:30859"
     ],
     [
      "Klotiyanidin",
      "cid:86287519"
     ],
     [
      "Kodlemon",
      "cid:1787910"
     ],
     [
      "Krotoksifos",
      "cid:5371578"
     ],
     [
      "Krufomat",
      "cid:9300"
     ],
     [
      "Lambda-sihalotrin",
      "cid:6440557"
     ],
     [
      "Limonene",
      "cid:22311"
     ],
     [
      "Mekarbam",
      "cid:17434"
     ],
     [
      "Meksakarbat",
      "cid:9414"
     ],
     [
      "Metaflumizon",
      "cid:11614934"
     ],
     [
      "Metakrifos",
      "cid:3034435"
     ],
     [
      "Metam",
      "cid:3001858"
     ],
     [
      "Metoflutrin",
      "cid:5282227"
     ],
     [
      "Metoksifenozid",
      "cid:105010"
     ],
     [
      "Metolkarb",
      "cid:14322"
     ],
     [
      "S-Metopren",
      "cid:1711973"
     ],
     [
      "Nitrogen",
      "cid:947"
     ],
     [
      "2-Nitroguanidin",
      "cid:11174"
     ],
     [
      "4-Nitroklorobenzen",
      "cid:7474"
     ],
     [
      "Novaluron",
      "cid:93541"
     ],
     [
      "Noviflumuron",
      "cid:9828359"
     ],
     [
      "Oksidemeton-metil",
      "cid:4618"
     ],
     [
      "2-(Oktiltiyo)etanol",
      "cid:19079"
     ],
     [
      "Orang oil",
      "cid:62161"
     ],
     [
      "cis-Permetrin",
      "cid:40463"
     ],
     [
      "Pimetrozin",
      "cid:9576037"
     ],
     [
      "Piperonil butoksid",
      "cid:5794"
     ],
     [
      "Piretrin II",
      "cid:5281555"
     ],
     [
      "Piridaben",
      "cid:91754"
     ],
     [
      "Piridafentiyon",
      "cid:8381"
     ],
     [
      "Piridalil",
      "cid:11488729"
     ],
     [
      "Piriflukinazon",
      "cid:11842644"
     ],
     [
      "Pirimifos-etil",
      "cid:31957"
     ],
     [
      "Profenofos",
      "cid:38779"
     ],
     [
      "Promekarb",
      "cid:17516"
     ],
     [
      "Propargit",
      "cid:4936"
     ],
     [
      "Propetamfos",
      "cid:5372405"
     ],
     [
      "Protiyofos",
      "cid:36870"
     ],
     [
      "Protoat",
      "cid:16774"
     ],
     [
      "Sevadin",
      "cid:5380394"
     ],
     [
      "Sienopirafen",
      "cid:18772482"
     ],
     [
      "Sifenotrin",
      "cid:38283"
     ],
     [
      "Siflumetofen",
      "cid:11496052"
     ],
     [
      "β-Siflutrin",
      "cid:56608859"
     ],
     [
      "γ-Sihalotrin",
      "cid:6440554"
     ],
     [
      "Siklaniliprol",
      "cid:24822142"
     ],
     [
      "α-Sipermetrin",
      "cid:93357"
     ],
     [
      "Siyantraniliprol",
      "cid:11578610"
     ],
     [
      "Spirodiklofen",
      "cid:177863"
     ],
     [
      "Spiromesifen",
      "cid:9907412"
     ],
     [
      "Sulprofos",
      "cid:37125"
     ],
     [
      "Sülfoksaflor",
      "cid:16723172"
     ],
     [
      "Tau-fluvalinat",
      "cid:91768"
     ],
     [
      "Tebufenozid",
      "cid:91773"
     ],
     [
      "Tebufenpirad",
      "cid:86354"
     ],
     [
      "Tebupirimfos",
      "cid:93516"
     ],
     [
      "Teflubenzuron",
      "cid:91734"
     ],
     [
      "Teflutrin",
      "cid:11534837"
     ],
     [
      "Terbufos",
      "cid:25670"
     ],
     [
      "11-Tetradesenil asetat, (11E)-",
      "cid:5367650"
     ],
     [
      "11-Tetradesenil asetat, (11Z)-",
      "cid:5367692"
     ],
     [
      "Tetradifon",
      "cid:8305"
     ],
     [
      "Tetraklorvinfos",
      "cid:5284462"
     ],
     [
      "Tioksazafen",
      "cid:695679"
     ],
     [
      "Tiyametoksam",
      "cid:5821911"
     ],
     [
      "Tiyodikarb",
      "cid:62155"
     ],
     [
      "Tiyofanoks",
      "cid:38235"
     ],
     [
      "Tiyometon",
      "cid:12541"
     ],
     [
      "Tiyosiklam",
      "cid:35970"
     ],
     [
      "Toksafen",
      "cid:5284469"
     ],
     [
      "Tolfenpirad",
      "cid:10110536"
     ],
     [
      "Tralometrin",
      "cid:48132"
     ],
     [
      "Triazamat",
      "cid:86306"
     ],
     [
      "Triazofos",
      "cid:32184"
     ],
     [
      "Triflumezopirim",
      "cid:57414497"
     ],
     [
      "Triflumuron",
      "cid:47445"
     ],
     [
      "1,1,1-trikloroetan",
      "cid:6278"
     ],
     [
      "Trikloronat",
      "cid:9477"
     ],
     [
      "2,3,5-Trimetilfenil metilkarbamat",
      "cid:25550"
     ],
     [
      "Tripren",
      "cid:6439708"
     ],
     [
      "γ-Undekalakton",
      "cid:7714"
     ],
     [
      "2-Undekanon",
      "cid:8163"
     ],
     [
      "Vamidotiyon",
      "cid:560193"
     ],
     [
      "(Z)-Metomil",
      "cid:5360521"
     ],
     [
      "Zeta-sipermetrin",
      "cid:12617362"
     ]
    ]
   },
   {
    "title": "Kovucular",
    "items": [
     [
      "Metil antranilat",
      "cid:8635"
     ],
     [
      "Metil neodekanamit",
      "cid:15655387"
     ],
     [
      "4-Metilfenil asetat",
      "cid:8797"
     ]
    ]
   },
   {
    "title": "Mollusisitler",
    "items": [
     [
      "Metaldehid",
      "cid:61021"
     ],
     [
      "Trifenmorf",
      "cid:14993"
     ]
    ]
   },
   {
    "title": "Nematisitler",
    "items": [
     [
      "Fluazaindolizin",
      "cid:46944253"
     ],
     [
      "Fostiyazat",
      "cid:91758"
     ],
     [
      "Fostiyetan",
      "cid:30684"
     ],
     [
      "İmisiyafos",
      "cid:18772487"
     ],
     [
      "Kadusafos",
      "cid:91752"
     ],
     [
      "Tiyonazin",
      "cid:9272"
     ]
    ]
   },
   {
    "title": "Pestisit metabolitleri",
    "items": [
     [
      "3,5,6-Trikloro-2-piridinol",
      "cid:23017"
     ]
    ]
   },
   {
    "title": "Rodentisitler",
    "items": [
     [
      "Brodifakum",
      "cid:54680676"
     ],
     [
      "Bromadiolon",
      "cid:54680085"
     ],
     [
      "Brometalin",
      "cid:44465"
     ],
     [
      "Difasinon",
      "cid:6719"
     ],
     [
      "Difenakum",
      "cid:54676884"
     ],
     [
      "Difetiyalon",
      "cid:91771"
     ],
     [
      "Flokumafen",
      "cid:54698175"
     ],
     [
      "Fluoroasetamit",
      "cid:12542"
     ],
     [
      "Karbonmonoksit",
      "cid:281"
     ],
     [
      "Kloraloz",
      "cid:7057995"
     ],
     [
      "3-Kloro-1,2-propanediol",
      "cid:7290"
     ],
     [
      "Klorofasinon",
      "cid:19402"
     ],
     [
      "Krimidin",
      "cid:10813"
     ],
     [
      "Kumafuril",
      "cid:54689800"
     ],
     [
      "(+-)-Kumaklor",
      "cid:54682651"
     ],
     [
      "Kumatetralil",
      "cid:54678504"
     ],
     [
      "Pindon",
      "cid:6732"
     ],
     [
      "Silirozit",
      "cid:441871"
     ],
     [
      "Valon",
      "cid:6733"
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
    "title": "Diğer ve deneysel ilaçlar · Alkoller, fenoller ve eterler",
    "items": [
     [
      "Afidikolin",
      "cid:457964"
     ],
     [
      "α-D-Arabinofuranoz",
      "cid:9996708"
     ],
     [
      "Artenimol",
      "cid:3000518"
     ],
     [
      "1,1-Bis(4-hidroksifenil)sikloheksan",
      "cid:232446"
     ],
     [
      "Bisfenol A diglisidil eter",
      "cid:2286"
     ],
     [
      "2,5-Di-tert-bütilhidrokinon",
      "cid:2374"
     ],
     [
      "Dietilen glikol dietil eter",
      "cid:8179"
     ],
     [
      "Diglim",
      "cid:8150"
     ],
     [
      "1,2-Dihidroksinaftalen",
      "cid:11318"
     ],
     [
      "Epigalokatekin",
      "cid:72277"
     ],
     [
      "Fenoksietanol",
      "cid:31236"
     ],
     [
      "Ginsenosides",
      "cid:3086007"
     ],
     [
      "Glikol monoetil eter",
      "cid:8076"
     ],
     [
      "1,6-Heksanediol",
      "cid:12374"
     ],
     [
      "25-Hidroksikolesterol",
      "cid:65094"
     ],
     [
      "İzosorbid",
      "cid:12597"
     ],
     [
      "Kannabinol",
      "cid:2543"
     ],
     [
      "β-L-Kinovopiranoz",
      "cid:6713579"
     ],
     [
      "(+)-Laktoz",
      "cid:440995"
     ],
     [
      "Lupeol",
      "cid:259846"
     ],
     [
      "Mestranol",
      "cid:6291"
     ],
     [
      "2-Metoksiestradiol",
      "cid:66414"
     ],
     [
      "R-(-)-1,2-Propanediol",
      "cid:259994"
     ],
     [
      "(4S)-2-Metil-2,4-pentanediol",
      "cid:5288834"
     ],
     [
      "Sarsasapogenin",
      "cid:92095"
     ],
     [
      "Selulaz",
      "cid:440950"
     ],
     [
      "Sitoglusid",
      "cid:5742590"
     ],
     [
      "1,4-Sorbitan",
      "cid:10953859"
     ],
     [
      "Tetraglim",
      "cid:8925"
     ],
     [
      "Tokotrienol",
      "cid:9929901"
     ],
     [
      "Triglim",
      "cid:8189"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Azotlu bileşikler (A–İ)",
    "items": [
     [
      "Agmatin",
      "cid:199"
     ],
     [
      "Ajmalizin",
      "cid:441975"
     ],
     [
      "Akalabrutinib",
      "cid:71226662"
     ],
     [
      "Aloksistatin",
      "cid:65663"
     ],
     [
      "2-Amino-1-metil-6-fenilimidazo(4,5-b)piridin",
      "cid:1530"
     ],
     [
      "2-(2-amino-3-metoksifenil)-4H-1-Benzopiran-4-on",
      "cid:4713"
     ],
     [
      "7-Amino-4-metilkumarin",
      "cid:92249"
     ],
     [
      "3-Aminobenzoik asit",
      "cid:7419"
     ],
     [
      "2-Aminofenol",
      "cid:5801"
     ],
     [
      "4-Aminofenol",
      "cid:403"
     ],
     [
      "Aminoguanidin",
      "cid:2146"
     ],
     [
      "S-2-Aminoheksanoik asit",
      "cid:6991974"
     ],
     [
      "5-Aminoimidazol-4-karboksamit",
      "cid:9679"
     ],
     [
      "Aminoizobutirik asit",
      "cid:6119"
     ],
     [
      "(Aminooksi)asetik asit",
      "cid:286"
     ],
     [
      "Aminopterin",
      "cid:169371"
     ],
     [
      "Anizomisin",
      "cid:253602"
     ],
     [
      "Antra(1,9-kd)pirazol-6(2H)-on",
      "cid:8515"
     ],
     [
      "Antranilik asit",
      "cid:227"
     ],
     [
      "Arformoterol",
      "cid:3083544"
     ],
     [
      "D-Arginin",
      "cid:71070"
     ],
     [
      "Asenöramik asit",
      "cid:14017587"
     ],
     [
      "N-Asetil-D-glukosamin",
      "cid:439174"
     ],
     [
      "O-Asetil-L-serin",
      "cid:99478"
     ],
     [
      "N-Asetil-α-D-galaktosamin",
      "cid:84265"
     ],
     [
      "N-Asetil-α-D-nöraminik asit",
      "cid:444885"
     ],
     [
      "N-Asetil-β-nöraminik asit",
      "cid:445063"
     ],
     [
      "(+)-Atenolol",
      "cid:180559"
     ],
     [
      "Atipamezol",
      "cid:71310"
     ],
     [
      "Atrasentan",
      "cid:159594"
     ],
     [
      "8-Azaguanin",
      "cid:135403646"
     ],
     [
      "Benaktizin",
      "cid:9330"
     ],
     [
      "Benzamidin",
      "cid:2332"
     ],
     [
      "Benzodiazepin",
      "cid:134664"
     ],
     [
      "Bikukulin",
      "cid:10237"
     ],
     [
      "Bis-tris propan",
      "cid:125132"
     ],
     [
      "Bisantren",
      "cid:5351322"
     ],
     [
      "Bizin",
      "cid:8761"
     ],
     [
      "Bizoktrizol",
      "cid:3571576"
     ],
     [
      "Bq-123",
      "cid:443289"
     ],
     [
      "Bufotenin",
      "cid:10257"
     ],
     [
      "Bütalbital",
      "cid:2481"
     ],
     [
      "Bütil siyanoakrilat",
      "cid:23087"
     ],
     [
      "Daktolisib",
      "cid:11977753"
     ],
     [
      "Dehidroalanin",
      "cid:123991"
     ],
     [
      "Deksverapamil",
      "cid:65808"
     ],
     [
      "Deoksiinozin",
      "cid:135398593"
     ],
     [
      "Diazikuon",
      "cid:42616"
     ],
     [
      "6-Diazo-5-okso-L-norlösin",
      "cid:9087"
     ],
     [
      "Dietanolamin",
      "cid:8113"
     ],
     [
      "Difenilguanidin",
      "cid:7594"
     ],
     [
      "Dihidrurasil",
      "cid:649"
     ],
     [
      "Dihidruridin",
      "cid:94312"
     ],
     [
      "N,N-Dimetilarginin",
      "cid:123831"
     ],
     [
      "N,N-Dimetilglizin",
      "cid:673"
     ],
     [
      "Dimetiltriptamin",
      "cid:6089"
     ],
     [
      "1,3-Dinitrobenzen",
      "cid:7452"
     ],
     [
      "Distamisin A",
      "cid:3115"
     ],
     [
      "Dnqks",
      "cid:3899541"
     ],
     [
      "Dodesildimetilamin oksit",
      "cid:15433"
     ],
     [
      "Dodesiltrimetilamonyum",
      "cid:8153"
     ],
     [
      "Dpkpks",
      "cid:1329"
     ],
     [
      "Droloksifen",
      "cid:3033767"
     ],
     [
      "Drometrizol",
      "cid:17113"
     ],
     [
      "Edrofonyum",
      "cid:3202"
     ],
     [
      "Ekstazi",
      "cid:1615"
     ],
     [
      "Eliptizin",
      "cid:3213"
     ],
     [
      "Enalaprilat",
      "cid:5462501"
     ],
     [
      "Enilurasil",
      "cid:43157"
     ],
     [
      "Entinostat",
      "cid:4261"
     ],
     [
      "Etakridin",
      "cid:2017"
     ],
     [
      "Etanidazol",
      "cid:3276"
     ],
     [
      "Etanolamin",
      "cid:700"
     ],
     [
      "Etidyum",
      "cid:3624"
     ],
     [
      "Etil 3-aminobenzoat",
      "cid:11400"
     ],
     [
      "7-Etil-10-hidroksikamptotesin",
      "cid:104842"
     ],
     [
      "α-Etil-2-okso-1-pirolidineasetamit",
      "cid:59708"
     ],
     [
      "N-Etilmaleimit",
      "cid:4362"
     ],
     [
      "(-)-Etodolak",
      "cid:667528"
     ],
     [
      "Fadrozol",
      "cid:59693"
     ],
     [
      "Fenebrutinib",
      "cid:86567195"
     ],
     [
      "D-Fenilalanin",
      "cid:71567"
     ],
     [
      "6-(fenilmetoksi)-9H-Purin-2-amin",
      "cid:4578"
     ],
     [
      "Fenretinid",
      "cid:5288209"
     ],
     [
      "Fensiklidin",
      "cid:6468"
     ],
     [
      "Finerenon",
      "cid:60150535"
     ],
     [
      "Folinik asit",
      "cid:135403648"
     ],
     [
      "31H-ftalosiyanin",
      "cid:5282330"
     ],
     [
      "Ftalosiyanin",
      "cid:86280045"
     ],
     [
      "Gaboksadol",
      "cid:3448"
     ],
     [
      "Geldanamisin",
      "cid:5288382"
     ],
     [
      "Glikoluril",
      "cid:62347"
     ],
     [
      "Glisinamit",
      "cid:69020"
     ],
     [
      "α-Glizin",
      "cid:5257127"
     ],
     [
      "D-Glutamik asit",
      "cid:23327"
     ],
     [
      "Guanidinoasetik asit",
      "cid:763"
     ],
     [
      "Heksametonyum",
      "cid:3604"
     ],
     [
      "Hematoporfirin",
      "cid:11103"
     ],
     [
      "3-Hidroksiantranilik asit",
      "cid:86"
     ],
     [
      "2-Hidroksikinolin",
      "cid:6038"
     ],
     [
      "4-Hidroksitamoksifen",
      "cid:449459"
     ],
     [
      "Higromisin B",
      "cid:35766"
     ],
     [
      "L-Homoarginin",
      "cid:9085"
     ],
     [
      "İdazoksan",
      "cid:54459"
     ],
     [
      "İlomastat",
      "cid:132519"
     ],
     [
      "İmidazolidinil urea",
      "cid:38258"
     ],
     [
      "İndol-3-karbinol",
      "cid:3712"
     ],
     [
      "1H-İndol-3-propanoik asit",
      "cid:3744"
     ],
     [
      "İzobutil 2-siyanoakrilat",
      "cid:14046"
     ],
     [
      "3-İzobutil-1-metilksantin",
      "cid:3758"
     ],
     [
      "İzobutiramit",
      "cid:68424"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Azotlu bileşikler (K–V)",
    "items": [
     [
      "α-Kainik asit",
      "cid:10255"
     ],
     [
      "Kalsein",
      "cid:65079"
     ],
     [
      "Kalsimisin",
      "cid:11957499"
     ],
     [
      "Kandesartan sileksetil",
      "cid:2540"
     ],
     [
      "Karbamilkolin",
      "cid:2551"
     ],
     [
      "γ-Karboksiglutamik asit",
      "cid:104625"
     ],
     [
      "Kastanospermin",
      "cid:54445"
     ],
     [
      "Keleritrin",
      "cid:2703"
     ],
     [
      "Kinaldik asit",
      "cid:7124"
     ],
     [
      "Kinpirol",
      "cid:54562"
     ],
     [
      "Kipazin",
      "cid:5011"
     ],
     [
      "Kiskualik asit",
      "cid:40539"
     ],
     [
      "Kordisepin",
      "cid:6303"
     ],
     [
      "Laurokapram",
      "cid:42981"
     ],
     [
      "Levalorfan",
      "cid:5359371"
     ],
     [
      "Levkromakalim",
      "cid:93504"
     ],
     [
      "Levorfanol",
      "cid:5359272"
     ],
     [
      "D-Lizin",
      "cid:57449"
     ],
     [
      "D-Lösin",
      "cid:439524"
     ],
     [
      "LSD",
      "cid:5761"
     ],
     [
      "Luminol",
      "cid:10638"
     ],
     [
      "Marimastat",
      "cid:119031"
     ],
     [
      "MDA",
      "cid:1614"
     ],
     [
      "Medetomidin",
      "cid:68602"
     ],
     [
      "Metakolin",
      "cid:1993"
     ],
     [
      "Metil siyanoakrilat",
      "cid:8711"
     ],
     [
      "N-Metil-D-glukamin",
      "cid:8567"
     ],
     [
      "α-Metil-p-tirozin",
      "cid:3125"
     ],
     [
      "N-Metiletilamin",
      "cid:12219"
     ],
     [
      "O-Metilhidroksilamin",
      "cid:4113"
     ],
     [
      "1-Metilsitozin",
      "cid:79143"
     ],
     [
      "Mikofenolat mofetil",
      "cid:5281078"
     ],
     [
      "Mizonidazol",
      "cid:26105"
     ],
     [
      "Mizoribin",
      "cid:104762"
     ],
     [
      "D-(-)-Monapterin",
      "cid:135460965"
     ],
     [
      "2-(4-morfolinil)-8-Fenil-4H-1-benzopiran-4-on",
      "cid:3973"
     ],
     [
      "N,N'-Difenil-P-fenilenediamin",
      "cid:6319"
     ],
     [
      "Neokarzinostatin kromofor",
      "cid:447545"
     ],
     [
      "Neopterin",
      "cid:135398721"
     ],
     [
      "Ng-monometil-l-arginin",
      "cid:132862"
     ],
     [
      "NG-Nitro-L-arginin metil ester",
      "cid:39836"
     ],
     [
      "Nipekotik asit",
      "cid:4498"
     ],
     [
      "Nitrik asit",
      "cid:944"
     ],
     [
      "Nitrilotriasetik asit",
      "cid:8758"
     ],
     [
      "3-Nitro-L-tirozin",
      "cid:65124"
     ],
     [
      "7-Nitroindazol",
      "cid:1893"
     ],
     [
      "Nitrus asit",
      "cid:24529"
     ],
     [
      "Nomega-nitro-L-arginin",
      "cid:440005"
     ],
     [
      "Oksamik asit",
      "cid:974"
     ],
     [
      "Oksipurinol",
      "cid:135398752"
     ],
     [
      "8-Okso-2'-deoksiguanozin",
      "cid:135440064"
     ],
     [
      "1,8-Oktanediamin",
      "cid:24250"
     ],
     [
      "Oktokrilen",
      "cid:22571"
     ],
     [
      "Onapriston",
      "cid:5311505"
     ],
     [
      "Oterasil",
      "cid:4604"
     ],
     [
      "Padimat-O",
      "cid:30541"
     ],
     [
      "Pentamidin",
      "cid:4735"
     ],
     [
      "Pirarubisin",
      "cid:11296583"
     ],
     [
      "3-Piridinekarboksaldehid",
      "cid:10371"
     ],
     [
      "Pirolokinolin kinon",
      "cid:1024"
     ],
     [
      "Porfiromisin",
      "cid:13116"
     ],
     [
      "Proflavin",
      "cid:7099"
     ],
     [
      "D-Prolin",
      "cid:8988"
     ],
     [
      "Propidyum",
      "cid:4939"
     ],
     [
      "Propionamit",
      "cid:6578"
     ],
     [
      "(-)-Propionilkarnitin",
      "cid:188824"
     ],
     [
      "Puromisin",
      "cid:439530"
     ],
     [
      "(2R)-1-(2,6-Dimetilfenoksi)propan-2-amin",
      "cid:180621"
     ],
     [
      "Reboksetin",
      "cid:127151"
     ],
     [
      "Resikimod",
      "cid:159603"
     ],
     [
      "Rifamisin",
      "cid:6324616"
     ],
     [
      "Rolipram",
      "cid:5092"
     ],
     [
      "Roskovitin",
      "cid:160355"
     ],
     [
      "Rubitekan",
      "cid:472335"
     ],
     [
      "(2S)-2-Amino-5-oksopentanoik asit",
      "cid:193305"
     ],
     [
      "(-)-Salbutamol",
      "cid:123600"
     ],
     [
      "Salisilanilid",
      "cid:6872"
     ],
     [
      "Salisilhidroksamik asit",
      "cid:66644"
     ],
     [
      "Selperkatinib",
      "cid:134436906"
     ],
     [
      "Serulenin",
      "cid:5282054"
     ],
     [
      "Siklolösin",
      "cid:2901"
     ],
     [
      "Siklopiazonik asit",
      "cid:54682463"
     ],
     [
      "Silengitid",
      "cid:176873"
     ],
     [
      "Simendan",
      "cid:60867"
     ],
     [
      "Sitokalazin B",
      "cid:5311281"
     ],
     [
      "Solasodin",
      "cid:442985"
     ],
     [
      "Staurosporin",
      "cid:44259"
     ],
     [
      "Streptonigrin",
      "cid:5298"
     ],
     [
      "Svainsonin",
      "cid:51683"
     ],
     [
      "Tamibaroten",
      "cid:108143"
     ],
     [
      "Tanespimisin",
      "cid:6505803"
     ],
     [
      "Tetrabutilamonyum",
      "cid:16028"
     ],
     [
      "Tetrametilamonyum",
      "cid:6380"
     ],
     [
      "Tetrandrin",
      "cid:73078"
     ],
     [
      "Tetretilamonyum",
      "cid:5413"
     ],
     [
      "Tilidin",
      "cid:30131"
     ],
     [
      "Tirapazamin",
      "cid:135413511"
     ],
     [
      "Tranilast",
      "cid:5282230"
     ],
     [
      "Tranilsipromin",
      "cid:5530"
     ],
     [
      "Trietilenemelamin",
      "cid:5799"
     ],
     [
      "Trikostatin A",
      "cid:444732"
     ],
     [
      "N,N,N-Trimetilglisinyum",
      "cid:248"
     ],
     [
      "Trinitrotoluen",
      "cid:8376"
     ],
     [
      "D-Triptofan",
      "cid:9060"
     ],
     [
      "Tris nedir",
      "cid:6503"
     ],
     [
      "Tubersidin",
      "cid:6245"
     ],
     [
      "Ubenimeks",
      "cid:72172"
     ],
     [
      "γ-Ureidonorvalin",
      "cid:6992098"
     ],
     [
      "Urokanik asit",
      "cid:736715"
     ],
     [
      "Veliparib",
      "cid:11960529"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Halojenli bileşikler",
    "items": [
     [
      "Alpelisib",
      "cid:56649450"
     ],
     [
      "Alvosidib",
      "cid:5287969"
     ],
     [
      "4-(2-Aminoetil)benzenesülfonil florür",
      "cid:1701"
     ],
     [
      "Arketamin",
      "cid:644025"
     ],
     [
      "Asetil klorür",
      "cid:6367"
     ],
     [
      "Asivisin",
      "cid:294641"
     ],
     [
      "2C-B",
      "cid:98527"
     ],
     [
      "Basmisanil",
      "cid:57336276"
     ],
     [
      "Benztiyazid",
      "cid:2343"
     ],
     [
      "Brigatinib",
      "cid:68165256"
     ],
     [
      "5-Bromo-2'-deoksiuridin",
      "cid:6035"
     ],
     [
      "2-Bromofenol",
      "cid:7244"
     ],
     [
      "Bütil klorür",
      "cid:8005"
     ],
     [
      "5,6-Dikloro-1-(β-D-ribofuranosil)benzimidazol",
      "cid:5894"
     ],
     [
      "2,3-Dikloro-5,6-disiyano-1,4-benzokinon",
      "cid:6775"
     ],
     [
      "Dikloroizosiyanurat",
      "cid:16726"
     ],
     [
      "1,2-Diklorotetrafloroetan",
      "cid:6429"
     ],
     [
      "Doksifluridin",
      "cid:18343"
     ],
     [
      "Entrektinib",
      "cid:25141092"
     ],
     [
      "Florfenikol",
      "cid:114811"
     ],
     [
      "(+)-Fluoksetin",
      "cid:1548970"
     ],
     [
      "2-Fluoro-2-deoksi-D-glukoz",
      "cid:170049"
     ],
     [
      "5-Fluoruridin",
      "cid:9427"
     ],
     [
      "Fominoben",
      "cid:3407"
     ],
     [
      "Fosforofluoridat",
      "cid:65241"
     ],
     [
      "Gimerasil",
      "cid:54679224"
     ],
     [
      "Guanabenz",
      "cid:5702063"
     ],
     [
      "Hipokloröz asit",
      "cid:24341"
     ],
     [
      "3-İyodobenzilguanidin",
      "cid:60860"
     ],
     [
      "N-(2-İyodobenzoil)glizin",
      "cid:8614"
     ],
     [
      "5-İyodurasil",
      "cid:69672"
     ],
     [
      "Kabotegravir",
      "cid:54713659"
     ],
     [
      "Karprofen",
      "cid:2581"
     ],
     [
      "Klobetasol propionat",
      "cid:32798"
     ],
     [
      "Kloprostenol",
      "cid:5311053"
     ],
     [
      "Kloral",
      "cid:6407"
     ],
     [
      "Klorgilin",
      "cid:4380"
     ],
     [
      "1-Kloro-2,4-dinitrobenzen",
      "cid:6"
     ],
     [
      "2-Kloro-5-nitrobenzanilid",
      "cid:644213"
     ],
     [
      "Kloroaseton",
      "cid:6571"
     ],
     [
      "4-Klorobenzoik asit",
      "cid:6318"
     ],
     [
      "1-(3-Klorofenil)piperazin",
      "cid:1355"
     ],
     [
      "2-Klorofenol",
      "cid:7245"
     ],
     [
      "4-Klorofenol",
      "cid:4684"
     ],
     [
      "3-Klorofenol",
      "cid:7933"
     ],
     [
      "Klorprotiksen",
      "cid:667467"
     ],
     [
      "Larotrektinib",
      "cid:46188928"
     ],
     [
      "Levolansoprazol",
      "cid:9578006"
     ],
     [
      "Lodamin",
      "cid:369976"
     ],
     [
      "Lonafarnib",
      "cid:148195"
     ],
     [
      "Meglitinid",
      "cid:41214"
     ],
     [
      "Mitolaktol",
      "cid:5284380"
     ],
     [
      "Pemigatinib",
      "cid:86705695"
     ],
     [
      "Perflorodekalin",
      "cid:9386"
     ],
     [
      "Perflorooktan",
      "cid:9387"
     ],
     [
      "Perfluorobutan",
      "cid:9638"
     ],
     [
      "Perfluoroheksan",
      "cid:9639"
     ],
     [
      "Perfluoropropan",
      "cid:6432"
     ],
     [
      "Piriniksik asit",
      "cid:5694"
     ],
     [
      "(R)-Bikalutamit",
      "cid:56069"
     ],
     [
      "R134a",
      "cid:13129"
     ],
     [
      "Rakloprid",
      "cid:3033769"
     ],
     [
      "Remimazolam",
      "cid:9867812"
     ],
     [
      "Ritanserin",
      "cid:5074"
     ],
     [
      "(S)-Baklofen",
      "cid:44600"
     ],
     [
      "Sefiderokol",
      "cid:77843966"
     ],
     [
      "Selineksor",
      "cid:71481097"
     ],
     [
      "Selumetinib",
      "cid:10127622"
     ],
     [
      "Siproteron asetat",
      "cid:9880"
     ],
     [
      "Spiperon",
      "cid:5265"
     ],
     [
      "Tenoiltrifluoroaseton",
      "cid:5601"
     ],
     [
      "Tinuvin",
      "cid:62531"
     ],
     [
      "Tipifarnib",
      "cid:159324"
     ],
     [
      "Torsetrapib",
      "cid:159325"
     ],
     [
      "Triamsinolon asetonid",
      "cid:6436"
     ],
     [
      "2,4,6-Tribromofenol",
      "cid:1483"
     ],
     [
      "2,2,2-Trifluoroetanol",
      "cid:6409"
     ],
     [
      "Triklokarban",
      "cid:7547"
     ],
     [
      "Upadasitinib",
      "cid:58557659"
     ],
     [
      "Vatalanib",
      "cid:151194"
     ],
     [
      "Zolazepam",
      "cid:35775"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Hidrokarbonlar",
    "items": [
     [
      "β-Elemen",
      "cid:6918391"
     ],
     [
      "(-)-İzokariofilen",
      "cid:5281522"
     ],
     [
      "Pentan",
      "cid:8003"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Karbonil bileşikleri",
    "items": [
     [
      "Aldehido-D-ksiloz",
      "cid:644160"
     ],
     [
      "Aldehido-D-riboz",
      "cid:5311110"
     ],
     [
      "Andrografolid",
      "cid:5318517"
     ],
     [
      "Arabinoz",
      "cid:5460291"
     ],
     [
      "Asetat",
      "cid:175"
     ],
     [
      "Asiatik asit",
      "cid:119034"
     ],
     [
      "Avobenzon",
      "cid:51040"
     ],
     [
      "Bafilomisin A1",
      "cid:6436223"
     ],
     [
      "Benzaron",
      "cid:255968"
     ],
     [
      "1,3,5-Benzenetrikarboksilik asit",
      "cid:11138"
     ],
     [
      "Biokanin A",
      "cid:5280373"
     ],
     [
      "Brefeldin A",
      "cid:5287620"
     ],
     [
      "tert-Bütil format",
      "cid:61207"
     ],
     [
      "Daidzin",
      "cid:107971"
     ],
     [
      "Dehidrokolik asit",
      "cid:6674"
     ],
     [
      "Demanoz",
      "cid:161658"
     ],
     [
      "Deoksikortikosteron asetat",
      "cid:5952"
     ],
     [
      "Digitoksigenin",
      "cid:4369270"
     ],
     [
      "Digoksigenin",
      "cid:15478"
     ],
     [
      "2,2'-Dihidroksi-4-metoksibenzofenon",
      "cid:8569"
     ],
     [
      "2,3-Dihidroksibenzoik asit",
      "cid:19"
     ],
     [
      "Diosmetin",
      "cid:5281612"
     ],
     [
      "Dl-α-tokoferol asetat",
      "cid:2117"
     ],
     [
      "Dopak",
      "cid:547"
     ],
     [
      "Dromostanolon propionat",
      "cid:224004"
     ],
     [
      "Eskulin",
      "cid:5281417"
     ],
     [
      "Estradiol benzoat",
      "cid:222757"
     ],
     [
      "2-Etilheksil salisilat",
      "cid:8364"
     ],
     [
      "Etiokolanolon",
      "cid:5880"
     ],
     [
      "4-Fenilbutirik asit",
      "cid:4775"
     ],
     [
      "Fisetin",
      "cid:5281614"
     ],
     [
      "Flavon",
      "cid:10680"
     ],
     [
      "Florizin",
      "cid:6072"
     ],
     [
      "Formononetin",
      "cid:5280378"
     ],
     [
      "L-(-)-Fukoz",
      "cid:3034656"
     ],
     [
      "α-D-GALACTURONIC asit",
      "cid:445929"
     ],
     [
      "(+)-Genipin",
      "cid:442424"
     ],
     [
      "Gestoden",
      "cid:3033968"
     ],
     [
      "Gliseril 1-monooktanoat",
      "cid:3033877"
     ],
     [
      "Glitukan:G06186NU",
      "cid:10954115"
     ],
     [
      "β-D-Glukopiranuronik asit",
      "cid:441478"
     ],
     [
      "Hidrokortizon asetat",
      "cid:5744"
     ],
     [
      "Hidrokortizon bütirat",
      "cid:26133"
     ],
     [
      "3-(4-Hidroksi-3-metoksifenil)prop-2-enoik asit",
      "cid:709"
     ],
     [
      "4-Hidroksi-3,5-dimetoksisinamik asit",
      "cid:637775"
     ],
     [
      "2-Hidroksi-4-metoksibenzofenon",
      "cid:4632"
     ],
     [
      "4-Hidroksibutirik asit",
      "cid:10413"
     ],
     [
      "20-Hidroksiekdison",
      "cid:5459840"
     ],
     [
      "3-(4-Hidroksifenil)propionik asit",
      "cid:10394"
     ],
     [
      "4-Hidroksikumarin",
      "cid:54682930"
     ],
     [
      "Hidroksiprogesteron kaproat",
      "cid:169870"
     ],
     [
      "3-Hidroksipropionik asit",
      "cid:68152"
     ],
     [
      "Hiperforin",
      "cid:441298"
     ],
     [
      "Homosalat",
      "cid:8362"
     ],
     [
      "İkariin",
      "cid:5318997"
     ],
     [
      "İkosapent etil",
      "cid:9831415"
     ],
     [
      "İzoflavon",
      "cid:72304"
     ],
     [
      "İzokuersetin",
      "cid:5280804"
     ],
     [
      "İzopregnanolon",
      "cid:92787"
     ],
     [
      "İzoramnetin",
      "cid:5281654"
     ],
     [
      "Kalusteron",
      "cid:28204"
     ],
     [
      "Karbonat ion",
      "cid:19660"
     ],
     [
      "Khelin",
      "cid:3828"
     ],
     [
      "Kortizon asetat",
      "cid:5745"
     ],
     [
      "Kriptotanşinon",
      "cid:160254"
     ],
     [
      "Krisoeriol",
      "cid:5280666"
     ],
     [
      "O-Kumarik asit",
      "cid:637540"
     ],
     [
      "Laktid, L-",
      "cid:107983"
     ],
     [
      "D-Laktik asit",
      "cid:61503"
     ],
     [
      "Lasalosid A",
      "cid:5360807"
     ],
     [
      "Loksoprofen",
      "cid:3965"
     ],
     [
      "Malonaldehid",
      "cid:10964"
     ],
     [
      "3-O-Metilglukoz",
      "cid:8973"
     ],
     [
      "Mevastatin",
      "cid:64715"
     ],
     [
      "Monolaurin",
      "cid:14871"
     ],
     [
      "2,6-Naftalenedikarboksilik asit",
      "cid:14357"
     ],
     [
      "β-Naftoflavon",
      "cid:2361"
     ],
     [
      "α-Naftoflavon",
      "cid:11790"
     ],
     [
      "Nandrolon fenilpropionat",
      "cid:229455"
     ],
     [
      "Noretinodrel",
      "cid:6231"
     ],
     [
      "Oksalik",
      "cid:971"
     ],
     [
      "Oktabenzon",
      "cid:15797"
     ],
     [
      "Partenolid",
      "cid:6473881"
     ],
     [
      "Peoniflorin",
      "cid:442534"
     ],
     [
      "Piromelitik asit",
      "cid:6961"
     ],
     [
      "Prednizolon asetat",
      "cid:5834"
     ],
     [
      "Pregnanolon",
      "cid:31402"
     ],
     [
      "β-Propiolakton",
      "cid:2365"
     ],
     [
      "Propionat ion",
      "cid:104745"
     ],
     [
      "Prostaglandin D2",
      "cid:448457"
     ],
     [
      "Psikoz",
      "cid:90008"
     ],
     [
      "Psoralen",
      "cid:6199"
     ],
     [
      "Puerarin",
      "cid:5281807"
     ],
     [
      "(2R,3R,4R,5R)-2,3,4,5,6-Pentahidroksiheksanal",
      "cid:102288"
     ],
     [
      "(2R,3S,4R,5R)-2,3,4,5,6-Pentahidroksiheksanal",
      "cid:107526"
     ],
     [
      "(2R,3S,4S,5R)-2,3,4,5,6-Pentahidroksiheksanal",
      "cid:3037556"
     ],
     [
      "Ramnoz",
      "cid:19233"
     ],
     [
      "Resinferatoksin",
      "cid:5702546"
     ],
     [
      "(S)-Varfarin",
      "cid:54688261"
     ],
     [
      "Selastrol",
      "cid:122724"
     ],
     [
      "Sitrakonik asit",
      "cid:643798"
     ],
     [
      "Taksifolin",
      "cid:439533"
     ],
     [
      "Tanşinon I",
      "cid:114917"
     ],
     [
      "Testosteron propionat",
      "cid:5995"
     ],
     [
      "Timokinon",
      "cid:10281"
     ],
     [
      "α-Tokoferol asetat",
      "cid:86472"
     ],
     [
      "Trestolon",
      "cid:9838899"
     ],
     [
      "Trimetilen karbonat",
      "cid:123834"
     ],
     [
      "Triptolid",
      "cid:107985"
     ],
     [
      "Vortmanin",
      "cid:312145"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Organofosfor bileşikleri",
    "items": [
     [
      "Adenozin 5'-fosfosülfat",
      "cid:10238"
     ],
     [
      "AICA ribotid",
      "cid:65110"
     ],
     [
      "Deoksiuridin trifosfat",
      "cid:65070"
     ],
     [
      "Dihidrogenfosfat",
      "cid:1003"
     ],
     [
      "Dump",
      "cid:65063"
     ],
     [
      "Fosbretabulin",
      "cid:5351387"
     ],
     [
      "Fosfat",
      "cid:1061"
     ],
     [
      "3-Fosfo-D-gliserik asit",
      "cid:439183"
     ],
     [
      "Fosfo-L-serin",
      "cid:68841"
     ],
     [
      "Fosfo-L-tirozin",
      "cid:30819"
     ],
     [
      "Fosfoetanolamin",
      "cid:1015"
     ],
     [
      "N-Fosfonasetil-L-aspartik asit",
      "cid:39981"
     ],
     [
      "Fosforamidon",
      "cid:445114"
     ],
     [
      "Fosfruktoz",
      "cid:84951"
     ],
     [
      "β-Gliserofosfat",
      "cid:2526"
     ],
     [
      "α-D-Glukoz 1-fosfat",
      "cid:65533"
     ],
     [
      "Glukoz-6-fosfat",
      "cid:439958"
     ],
     [
      "Manoz 6-fosfat",
      "cid:6101690"
     ],
     [
      "Medronik asit",
      "cid:16124"
     ],
     [
      "α,β-Metilen-ATP",
      "cid:91557"
     ],
     [
      "Nadid (JAN/USAN/INN)",
      "cid:5893"
     ],
     [
      "4-Nitrofenil fosfat",
      "cid:378"
     ],
     [
      "Pirofosforik asit",
      "cid:1023"
     ],
     [
      "Psilocybin",
      "cid:10624"
     ],
     [
      "Sitidin difosfat",
      "cid:6132"
     ],
     [
      "Sn-gliserol 3-fosfat",
      "cid:439162"
     ],
     [
      "5'-Timidilik asit",
      "cid:9700"
     ],
     [
      "Tiyamin difosfat",
      "cid:1132"
     ],
     [
      "Trietil fosfat",
      "cid:6535"
     ],
     [
      "Trifosforik asit",
      "cid:983"
     ],
     [
      "N,N,N-Trimetil-2-(fosfonooksi)etanaminyum",
      "cid:1014"
     ],
     [
      "Trioz fosfat",
      "cid:439168"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Organokükürt bileşikleri",
    "items": [
     [
      "Akselerator CZ",
      "cid:7232"
     ],
     [
      "Akselerator DM",
      "cid:8447"
     ],
     [
      "Aliltiyurea",
      "cid:1549517"
     ],
     [
      "2-Amino-4-(S-bütilsülfonimidoil)bütanoik asit",
      "cid:21157"
     ],
     [
      "2-Aminotiyazol",
      "cid:2155"
     ],
     [
      "8-Anilino-1-naftalenesülfonik asit",
      "cid:1369"
     ],
     [
      "Argatroban",
      "cid:92722"
     ],
     [
      "Avibaktam",
      "cid:9835049"
     ],
     [
      "Batimastat",
      "cid:5362422"
     ],
     [
      "Benzenesülfinik asit",
      "cid:12057"
     ],
     [
      "CHES",
      "cid:66898"
     ],
     [
      "Dalfopristin",
      "cid:6323289"
     ],
     [
      "Dietilditiyokarbamik asit",
      "cid:8987"
     ],
     [
      "Dimetil sülfon",
      "cid:6213"
     ],
     [
      "Ditiyoeritritol",
      "cid:439352"
     ],
     [
      "Ditiyotreitol",
      "cid:446094"
     ],
     [
      "Ditiyotreitol",
      "cid:439196"
     ],
     [
      "Dpdp",
      "cid:104787"
     ],
     [
      "Epotilon B",
      "cid:448013"
     ],
     [
      "Etanesülfonik asit",
      "cid:11668"
     ],
     [
      "2-Fenilbenzimidazol-5-sülfonik asit",
      "cid:33919"
     ],
     [
      "Feniltiyurea",
      "cid:676454"
     ],
     [
      "HEPES",
      "cid:23831"
     ],
     [
      "HEPES",
      "cid:23830"
     ],
     [
      "1-(5-izokinolinilsülfonil)-2-Metilpiperazin",
      "cid:3542"
     ],
     [
      "İzopropil β-D-tiyogalaktopiranozit",
      "cid:656894"
     ],
     [
      "Kolesterol sülfat",
      "cid:65076"
     ],
     [
      "Latrunkulin B",
      "cid:6436219"
     ],
     [
      "Lauril sülfat",
      "cid:8778"
     ],
     [
      "2-Merkaptobenzoik asit",
      "cid:5443"
     ],
     [
      "Merkaptoetanesülfonik asit",
      "cid:598"
     ],
     [
      "2-Merkaptopiridin",
      "cid:2723698"
     ],
     [
      "11-Merkaptundekanoik asit",
      "cid:543502"
     ],
     [
      "Metiamit",
      "cid:1548992"
     ],
     [
      "Metilen blue kation",
      "cid:4139"
     ],
     [
      "Metilizotiyazolinon",
      "cid:39800"
     ],
     [
      "5'-Metiltiyoadenozin",
      "cid:439176"
     ],
     [
      "D-Metiyonin",
      "cid:84815"
     ],
     [
      "Metiyonin sülfon",
      "cid:445282"
     ],
     [
      "Mops",
      "cid:70807"
     ],
     [
      "4-Morfolineetanesülfonik asit",
      "cid:78165"
     ],
     [
      "2-Naftalenesülfonik asit",
      "cid:8420"
     ],
     [
      "2-Nitro-5-sülfanilbenzoik asit",
      "cid:123648"
     ],
     [
      "S-Nitrosoglutatiyon",
      "cid:104858"
     ],
     [
      "Nokodazol",
      "cid:4122"
     ],
     [
      "Pevonedistat",
      "cid:16720766"
     ],
     [
      "PF-3758309",
      "cid:25227462"
     ],
     [
      "Piposülfan",
      "cid:17458"
     ],
     [
      "Siglitazon",
      "cid:2750"
     ],
     [
      "N-(2-(sikloheksiloksi)-4-Nitrofenil)metanesülfonamit",
      "cid:4553"
     ],
     [
      "Siklooktasülfur",
      "cid:66348"
     ],
     [
      "Silastatin",
      "cid:6435415"
     ],
     [
      "L-Sisteik asit",
      "cid:72886"
     ],
     [
      "D-Sistein",
      "cid:92851"
     ],
     [
      "L-Sistin zviterion",
      "cid:6992103"
     ],
     [
      "Suksimer",
      "cid:2724354"
     ],
     [
      "Sulizobenzon",
      "cid:19988"
     ],
     [
      "Sülfadoksin",
      "cid:17134"
     ],
     [
      "Sülfat",
      "cid:1117"
     ],
     [
      "Talipeksol",
      "cid:5374"
     ],
     [
      "Taurokenodeoksikolik asit",
      "cid:387316"
     ],
     [
      "Taurursodeoksikolik asit",
      "cid:9848818"
     ],
     [
      "Tiletamin",
      "cid:26533"
     ],
     [
      "Tiyamilal",
      "cid:3032285"
     ],
     [
      "Tiyodiglikol",
      "cid:5447"
     ],
     [
      "Tiyoglikolik asit",
      "cid:1133"
     ],
     [
      "Tiyorfan",
      "cid:3132"
     ],
     [
      "Tiyosülfurik asit",
      "cid:24478"
     ],
     [
      "P-Toluenesülfonamit",
      "cid:6269"
     ],
     [
      "U0126",
      "cid:3006531"
     ],
     [
      "Vinilsülfonik asit",
      "cid:62474"
     ],
     [
      "Zilöton",
      "cid:60490"
     ]
    ]
   },
   {
    "title": "Diğer ve deneysel ilaçlar · Organometalik ve organoelement bileşikleri",
    "items": [
     [
      "Dekametilsiklopentasiloksan",
      "cid:10913"
     ],
     [
      "Oktiltrietoksisilan",
      "cid:76262"
     ],
     [
      "Silanol",
      "cid:142154"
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
      "Alogliptin",
      "cid:11450633",
      "ATC A10BH04"
     ],
     [
      "Alosetron",
      "cid:2099",
      "ATC A03AE01"
     ],
     [
      "Asetoheksamit",
      "cid:1989",
      "ATC A10BB31"
     ],
     [
      "Buformin",
      "cid:2468",
      "ATC A10BA03"
     ],
     [
      "Deksfenfluramin",
      "cid:66265",
      "ATC A08AA04"
     ],
     [
      "Dietilpropion",
      "cid:7029",
      "ATC A08AA03"
     ],
     [
      "Difenoksilat",
      "cid:13505",
      "ATC A07DA01"
     ],
     [
      "1,8-Dihidroksiantrakinon",
      "cid:2950",
      "ATC A06AB03"
     ],
     [
      "Disikloverin",
      "cid:3042",
      "ATC A03AA07"
     ],
     [
      "Ent-nateglinid",
      "cid:60026",
      "ATC A10BX03"
     ],
     [
      "Ertugliflozin",
      "cid:44814423",
      "ATC A10BK04"
     ],
     [
      "Fenfluramin",
      "cid:3337",
      "ATC A08AA02"
     ],
     [
      "Fenformin",
      "cid:8249",
      "ATC A10BA01"
     ],
     [
      "Glikidon",
      "cid:91610",
      "ATC A10BB08"
     ],
     [
      "İpragliflozin",
      "cid:10453870",
      "ATC A10BK05"
     ],
     [
      "Karbenoksolon",
      "cid:636403",
      "ATC A02BX01"
     ],
     [
      "Karbutamit",
      "cid:9564",
      "ATC A10BB06"
     ],
     [
      "Kleboprid",
      "cid:2780",
      "ATC A03FA06"
     ],
     [
      "Klorobütanol",
      "cid:5977",
      "ATC A04AD04"
     ],
     [
      "Klorpropamid",
      "cid:2727",
      "ATC A10BB02"
     ],
     [
      "Kuinbolon",
      "cid:10360683",
      "ATC A14AA06"
     ],
     [
      "Lorkaserin",
      "cid:11658860",
      "ATC A08AA11"
     ],
     [
      "Lubiproston",
      "cid:157920",
      "ATC A06AX03"
     ],
     [
      "Mazindol",
      "cid:4020",
      "ATC A08AA05"
     ],
     [
      "Metformin",
      "cid:152743144",
      "ATC A10BA02"
     ],
     [
      "4-Metilumbeliferon",
      "cid:5280567",
      "ATC A05AX02"
     ],
     [
      "Miglustat",
      "cid:51634",
      "ATC A16AX06"
     ],
     [
      "N'-Metilnikotinamit",
      "cid:64950",
      "ATC A05AB01"
     ],
     [
      "Nifuroksazid",
      "cid:5337997",
      "ATC A07AX03"
     ],
     [
      "Nitisinon",
      "cid:115355",
      "ATC A16AX04"
     ],
     [
      "Nizatidin",
      "cid:4513",
      "ATC A02BA04"
     ],
     [
      "Noretandrolon",
      "cid:5858",
      "ATC A14AA09"
     ],
     [
      "Obetikolik asit",
      "cid:447715",
      "ATC A05AA04"
     ],
     [
      "Oksimetolon",
      "cid:5281034",
      "ATC A14AA05"
     ],
     [
      "Palonosetron",
      "cid:6337614",
      "ATC A04AA05"
     ],
     [
      "Pirenzepin",
      "cid:4848",
      "ATC A02BX03"
     ],
     [
      "Proglumit",
      "cid:4922",
      "ATC A02BX06"
     ],
     [
      "Propantelin",
      "cid:4934",
      "ATC A03AB05"
     ],
     [
      "Rasekadotril",
      "cid:107751",
      "ATC A07XA04"
     ],
     [
      "Rimonabant",
      "cid:104850",
      "ATC A08AX01"
     ],
     [
      "Roksatidin asetat",
      "cid:5105",
      "ATC A02BA06"
     ],
     [
      "Sapropterin",
      "cid:135398654",
      "ATC A16AX07"
     ],
     [
      "Sülfaguanidin",
      "cid:5324",
      "ATC A07AB03"
     ],
     [
      "Tegaserod",
      "cid:135409453",
      "ATC A06AX06"
     ],
     [
      "Tiazolidindion",
      "cid:5437",
      "ATC A10BG"
     ],
     [
      "Tolazamit",
      "cid:5503",
      "ATC A10BB05"
     ],
     [
      "Tolrestat",
      "cid:53359",
      "ATC A10XA01"
     ],
     [
      "Trietilenetetramin",
      "cid:5565",
      "ATC A16AX12"
     ],
     [
      "Troglitazon",
      "cid:5591",
      "ATC A10BG01"
     ],
     [
      "Vogliboz",
      "cid:444020",
      "ATC A10BF03"
     ]
    ]
   },
   {
    "title": "B · Kan ve kan yapıcı organlar",
    "items": [
     [
      "Argatroban anhidrus, (21R)-",
      "cid:152951",
      "ATC B01AE03"
     ],
     [
      "Asenokumarol",
      "cid:54676537",
      "ATC B01AA07"
     ],
     [
      "Beraprost",
      "cid:6917951",
      "ATC B01AC19"
     ],
     [
      "Fenindion",
      "cid:4760",
      "ATC B01AA02"
     ],
     [
      "Fenprokumon",
      "cid:54680692",
      "ATC B01AA04"
     ],
     [
      "FG 4592",
      "cid:11256664",
      "ATC B03XA05"
     ],
     [
      "İloprost",
      "cid:5311181",
      "ATC B01AC11"
     ],
     [
      "Ksimelagatran",
      "cid:9574101",
      "ATC B01AE05"
     ],
     [
      "Ksimelagatran [MI]",
      "cid:656635",
      "ATC B01AE05"
     ],
     [
      "Melagatran",
      "cid:183797",
      "ATC B01AE04"
     ],
     [
      "Seleksipag",
      "cid:9913767",
      "ATC B01AC27"
     ],
     [
      "Taurolidin",
      "cid:29566",
      "ATC B05CA05"
     ],
     [
      "Tiklopidin",
      "cid:5472",
      "ATC B01AC05"
     ],
     [
      "Tirofiban",
      "cid:60947",
      "ATC B01AC17"
     ],
     [
      "Treprostinil",
      "cid:6918140",
      "ATC B01AC21"
     ],
     [
      "Triflusal",
      "cid:9458",
      "ATC B01AC18"
     ],
     [
      "Vorapaksar",
      "cid:10077130",
      "ATC B01AC26"
     ]
    ]
   },
   {
    "title": "C · Kalp ve damar sistemi",
    "items": [
     [
      "Ajmalin",
      "cid:441080",
      "ATC C01BA05"
     ],
     [
      "Akadezin",
      "cid:17513",
      "ATC C01EB13"
     ],
     [
      "Alprenolol",
      "cid:2119",
      "ATC C07AA01"
     ],
     [
      "Ambrisentan",
      "cid:6918493",
      "ATC C02KX02"
     ],
     [
      "Amrinon",
      "cid:3698",
      "ATC C01CE01"
     ],
     [
      "Aprindin",
      "cid:2218",
      "ATC C01BB04"
     ],
     [
      "Asebutolol",
      "cid:1978",
      "ATC C07AB04"
     ],
     [
      "Bendroflumetiyazid",
      "cid:2315",
      "ATC C03AA01"
     ],
     [
      "Bepridil",
      "cid:2351",
      "ATC C08EA02"
     ],
     [
      "Bezafibrat",
      "cid:39042",
      "ATC C10AB02"
     ],
     [
      "Bosentan",
      "cid:104865",
      "ATC C02KX01"
     ],
     [
      "Buflomedil",
      "cid:2467",
      "ATC C04AX20"
     ],
     [
      "Bukladezin",
      "cid:9687",
      "ATC C01CE04"
     ],
     [
      "Bupranolol",
      "cid:2475",
      "ATC C07AA19"
     ],
     [
      "Debrizokin",
      "cid:2966",
      "ATC C02CC04"
     ],
     [
      "Delapril",
      "cid:5362116",
      "ATC C09AA12"
     ],
     [
      "Dihidralazin",
      "cid:10230",
      "ATC C02DB01"
     ],
     [
      "Diosmin",
      "cid:5281613",
      "ATC C05CA03"
     ],
     [
      "Dizopiramit",
      "cid:3114",
      "ATC C01BA03"
     ],
     [
      "Dofetilid",
      "cid:71329",
      "ATC C01BD04"
     ],
     [
      "Dopeksamin",
      "cid:55483",
      "ATC C01CA14"
     ],
     [
      "Enkainid",
      "cid:48041",
      "ATC C01BC08"
     ],
     [
      "Enoksimon",
      "cid:53708",
      "ATC C01CE03"
     ],
     [
      "Eprosartan",
      "cid:5281037",
      "ATC C09CA02"
     ],
     [
      "Esatenolol",
      "cid:175540",
      "ATC C07AB11"
     ],
     [
      "Etilefrin",
      "cid:3306",
      "ATC C01CA01"
     ],
     [
      "Fasudil",
      "cid:3547",
      "ATC C04AX32"
     ],
     [
      "Fendilin",
      "cid:3336",
      "ATC C08EA01"
     ],
     [
      "Fenoksibenzamin",
      "cid:4768",
      "ATC C04AX02"
     ],
     [
      "Fenoldopam",
      "cid:3341",
      "ATC C01CA19"
     ],
     [
      "Galopamil",
      "cid:1234",
      "ATC C08DA02"
     ],
     [
      "Hidroflumetiyazid",
      "cid:3647",
      "ATC C03AA02"
     ],
     [
      "4-[1-Hidroksi-2-(1-fenoksipropan-2-ilamino)propil]fenol",
      "cid:3783",
      "ATC C04AA01"
     ],
     [
      "3-Hidroksi-3-metilglutarik asit",
      "cid:1662",
      "ATC C10AX05"
     ],
     [
      "İfenprodil",
      "cid:3689",
      "ATC C04AX28"
     ],
     [
      "İndoramin",
      "cid:33625",
      "ATC C02CA02"
     ],
     [
      "İsradipin",
      "cid:3784",
      "ATC C08CA03"
     ],
     [
      "Kanrenon",
      "cid:13789",
      "ATC C03DA03"
     ],
     [
      "Ketanserin",
      "cid:3822",
      "ATC C02KD01"
     ],
     [
      "Klofibrat",
      "cid:2796",
      "ATC C10AB01"
     ],
     [
      "Konivaptan",
      "cid:151171",
      "ATC C03XA02"
     ],
     [
      "Ksamoterol",
      "cid:155774",
      "ATC C01CX07"
     ],
     [
      "Ksipamit",
      "cid:26618",
      "ATC C03BA10"
     ],
     [
      "Lasidipin",
      "cid:5311217",
      "ATC C08CA09"
     ],
     [
      "Lerkanidipin",
      "cid:65866",
      "ATC C08CA13"
     ],
     [
      "Levosimendan",
      "cid:3033825",
      "ATC C01CX08"
     ],
     [
      "Lidoflazin",
      "cid:3926",
      "ATC C08EX01"
     ],
     [
      "Linsidomin",
      "cid:5219",
      "ATC C01DX18"
     ],
     [
      "Lomitapid",
      "cid:9853053",
      "ATC C10AX12"
     ],
     [
      "Masitentan",
      "cid:16004692",
      "ATC C02KX04"
     ],
     [
      "Mefentermin",
      "cid:3677",
      "ATC C01CA11"
     ],
     [
      "Mefrusid",
      "cid:4047",
      "ATC C03BA05"
     ],
     [
      "Mekamilamin",
      "cid:4032",
      "ATC C02BB01"
     ],
     [
      "Metaraminol",
      "cid:5906",
      "ATC C01CA09"
     ],
     [
      "Metiklotiyazid",
      "cid:4121",
      "ATC C03AA08"
     ],
     [
      "Metirozin",
      "cid:441350",
      "ATC C02KB01"
     ],
     [
      "Metoksamin",
      "cid:6082",
      "ATC C01CA10"
     ],
     [
      "Metolazon",
      "cid:4170",
      "ATC C03BA08"
     ],
     [
      "Mibefradil",
      "cid:60663",
      "ATC C08CX01"
     ],
     [
      "Midodrin",
      "cid:4195",
      "ATC C01CA17"
     ],
     [
      "Miristil sülfat",
      "cid:5248",
      "ATC C05BB04"
     ],
     [
      "Moeksipril",
      "cid:91270",
      "ATC C09AA13"
     ],
     [
      "Moksonidin",
      "cid:4810",
      "ATC C02AC05"
     ],
     [
      "Molsidomin",
      "cid:5353788",
      "ATC C01DX12"
     ],
     [
      "Morisizin",
      "cid:34633",
      "ATC C01BG01"
     ],
     [
      "Naftidrofuril",
      "cid:4417",
      "ATC C04AX21"
     ],
     [
      "Nikardipin",
      "cid:4474",
      "ATC C08CA04"
     ],
     [
      "Nikorandil",
      "cid:47528",
      "ATC C01DX16"
     ],
     [
      "Nilvadipin",
      "cid:4494",
      "ATC C08CA10"
     ],
     [
      "Nisergolin",
      "cid:34040",
      "ATC C04AE02"
     ],
     [
      "Nisoldipin",
      "cid:4499",
      "ATC C08CA07"
     ],
     [
      "Nitrendipin",
      "cid:4507",
      "ATC C08CA08"
     ],
     [
      "Oksprenolol",
      "cid:4631",
      "ATC C07AA02"
     ],
     [
      "Pargilin",
      "cid:4688",
      "ATC C02KC01"
     ],
     [
      "Penbutolol",
      "cid:37464",
      "ATC C07AA23"
     ],
     [
      "Pereksilin",
      "cid:4746",
      "ATC C08EX02"
     ],
     [
      "Pinasidil anhidrus",
      "cid:4826",
      "ATC C02DG01"
     ],
     [
      "Piretanid",
      "cid:4849",
      "ATC C03CA03"
     ],
     [
      "3-Piridinemetanol",
      "cid:7510",
      "ATC C10AD05"
     ],
     [
      "Politiyazid",
      "cid:4870",
      "ATC C03AA05"
     ],
     [
      "Praktolol",
      "cid:4883",
      "ATC C07AB01"
     ],
     [
      "Prenalterol",
      "cid:42396",
      "ATC C01CA13"
     ],
     [
      "Prenilamin",
      "cid:9801",
      "ATC C01DX02"
     ],
     [
      "Prosilaridin",
      "cid:5284613",
      "ATC C01AB01"
     ],
     [
      "Regadenoson",
      "cid:219024",
      "ATC C01EB21"
     ],
     [
      "Rilmenidin",
      "cid:68712",
      "ATC C02AC06"
     ],
     [
      "Riociguat",
      "cid:11304743",
      "ATC C02KX05"
     ],
     [
      "Seliprolol",
      "cid:2663",
      "ATC C07AB08"
     ],
     [
      "Siklandelat",
      "cid:2893",
      "ATC C04AX01"
     ],
     [
      "Siklopentiyazid",
      "cid:2904",
      "ATC C03AA07"
     ],
     [
      "Siklotiyazid",
      "cid:2910",
      "ATC C03AA09"
     ],
     [
      "Silnidipin",
      "cid:5282138",
      "ATC C08CA14"
     ],
     [
      "Siprofibrat",
      "cid:2763",
      "ATC C10AB08"
     ],
     [
      "Spirapril",
      "cid:5311447",
      "ATC C09AA11"
     ],
     [
      "Talinolol",
      "cid:68770",
      "ATC C07AB13"
     ],
     [
      "Tienilik asit",
      "cid:38409",
      "ATC C03CC02"
     ],
     [
      "Tirasizin",
      "cid:71264",
      "ATC C01EB11"
     ],
     [
      "D-Tiroksin",
      "cid:8730",
      "ATC C10AX01"
     ],
     [
      "Tokainid",
      "cid:38945",
      "ATC C01BB03"
     ],
     [
      "Tolvaptan",
      "cid:216237",
      "ATC C03XA01"
     ],
     [
      "Trapidil",
      "cid:5531",
      "ATC C01DX11"
     ],
     [
      "Triklormetiyazid",
      "cid:5560",
      "ATC C03AA06"
     ],
     [
      "Trimetazidin",
      "cid:21109",
      "ATC C01EB15"
     ],
     [
      "Urapidil",
      "cid:5639",
      "ATC C02CA06"
     ],
     [
      "Vinkamin",
      "cid:15376",
      "ATC C04AX07"
     ],
     [
      "Zofenopril",
      "cid:92400",
      "ATC C09AA15"
     ]
    ]
   },
   {
    "title": "D · Deri (dermatolojik) ilaçlar",
    "items": [
     [
      "Amorolfin",
      "cid:54260",
      "ATC D01AE16"
     ],
     [
      "Amsinonid",
      "cid:443958",
      "ATC D07AC11"
     ],
     [
      "Antralin",
      "cid:2202",
      "ATC D05AC01"
     ],
     [
      "Benzododesinyum",
      "cid:8754",
      "ATC D09AA05"
     ],
     [
      "Bergapten",
      "cid:2355",
      "ATC D05BA03"
     ],
     [
      "Bifonazol",
      "cid:2378",
      "ATC D01AC10"
     ],
     [
      "Butenafin",
      "cid:2484",
      "ATC D01AE23"
     ],
     [
      "Desoksimetason",
      "cid:5311067",
      "ATC D07XC02"
     ],
     [
      "Difluprednat",
      "cid:443936",
      "ATC D07AC19"
     ],
     [
      "Etretinat",
      "cid:5282375",
      "ATC D05BB01"
     ],
     [
      "Flumetason",
      "cid:16490",
      "ATC D07XB01"
     ],
     [
      "Fluosinonid",
      "cid:9642",
      "ATC D07AC08"
     ],
     [
      "Flurandrenolid",
      "cid:15209",
      "ATC D07AC07"
     ],
     [
      "Halsinonid",
      "cid:443943",
      "ATC D07AD02"
     ],
     [
      "İmikimod",
      "cid:57469",
      "ATC D06BB10"
     ],
     [
      "İngenol mebutat",
      "cid:6918670",
      "ATC D06BX02"
     ],
     [
      "Klobetasol",
      "cid:5311051",
      "ATC D07AD01"
     ],
     [
      "Klorfenesin",
      "cid:7697",
      "ATC D01AE07"
     ],
     [
      "Mafenid",
      "cid:3998",
      "ATC D06BA03"
     ],
     [
      "Metilprednizolon aseponat",
      "cid:63019",
      "ATC D07AC14"
     ],
     [
      "8-Metoksipsoralen",
      "cid:4114",
      "ATC D05BA02"
     ],
     [
      "Mometazon",
      "cid:441335",
      "ATC D07XC03"
     ],
     [
      "Monobenzon",
      "cid:7638",
      "ATC D11AX13"
     ],
     [
      "Oktinoksat",
      "cid:5355130",
      "ATC D02BA02"
     ],
     [
      "Pirolnitrin",
      "cid:13916",
      "ATC D01AA07"
     ],
     [
      "Prednikarbat",
      "cid:6714002",
      "ATC D07AC18"
     ],
     [
      "Sulkonazol",
      "cid:5318",
      "ATC D01AC09"
     ],
     [
      "Tazaroten",
      "cid:5381",
      "ATC D05AX05"
     ],
     [
      "Trietanolamin",
      "cid:7618",
      "ATC D03AX12"
     ],
     [
      "Trimetilpsoralen",
      "cid:5585",
      "ATC D05BA01"
     ]
    ]
   },
   {
    "title": "G · Ürogenital sistem ve cinsiyet hormonları",
    "items": [
     [
      "Alfuzosin",
      "cid:2092",
      "ATC G04CA01"
     ],
     [
      "Asetohidroksamik asit",
      "cid:1990",
      "ATC G04BX03"
     ],
     [
      "Avanafil",
      "cid:9869929",
      "ATC G04BE10"
     ],
     [
      "Butokonazol",
      "cid:47472",
      "ATC G01AF15"
     ],
     [
      "Dapivirin",
      "cid:214347",
      "ATC G01AX17"
     ],
     [
      "Darifenasin",
      "cid:444031",
      "ATC G04BD10"
     ],
     [
      "Didrogesteron",
      "cid:9051",
      "ATC G03DB01"
     ],
     [
      "Dienestrol",
      "cid:667476",
      "ATC G03CC02"
     ],
     [
      "5,7-Diiyodo-8-hidroksikinolin",
      "cid:3728",
      "ATC G01AC01"
     ],
     [
      "Ekonazol",
      "cid:3198",
      "ATC G01AF05"
     ],
     [
      "Enklomifen",
      "cid:1548953",
      "ATC G03X"
     ],
     [
      "Etisteron",
      "cid:5284557",
      "ATC G03DC04"
     ],
     [
      "Fenazopiridin",
      "cid:4756",
      "ATC G04BX06"
     ],
     [
      "Fentikonazol",
      "cid:51755",
      "ATC G01AF12"
     ],
     [
      "Fesoterodin",
      "cid:6918558",
      "ATC G04BD11"
     ],
     [
      "Flavoksat",
      "cid:3354",
      "ATC G04BD02"
     ],
     [
      "Flibanserin",
      "cid:6918248",
      "ATC G02CX02"
     ],
     [
      "Gestrinon",
      "cid:27812",
      "ATC G03XA02"
     ],
     [
      "Heksetidin",
      "cid:3607",
      "ATC G01AX16"
     ],
     [
      "İzokonazol",
      "cid:3760",
      "ATC G01AF07"
     ],
     [
      "Klormadinon asetat",
      "cid:9324",
      "ATC G03DB06"
     ],
     [
      "Lasofoksifen",
      "cid:216416",
      "ATC G03XC03"
     ],
     [
      "Metergolin",
      "cid:28693",
      "ATC G02CB05"
     ],
     [
      "Metilergometrin",
      "cid:8226",
      "ATC G02AB01"
     ],
     [
      "Moksisilit",
      "cid:4260",
      "ATC G04BE06"
     ],
     [
      "Ospemifen",
      "cid:3036505",
      "ATC G03XC05"
     ],
     [
      "Promegeston",
      "cid:36709",
      "ATC G03DB07"
     ],
     [
      "Propiverin",
      "cid:4942",
      "ATC G04BD06"
     ],
     [
      "Prostaglandin E1",
      "cid:5280723",
      "ATC G04BE01"
     ],
     [
      "Ritodrin",
      "cid:33572",
      "ATC G02CA01"
     ],
     [
      "Sertakonazol",
      "cid:65863",
      "ATC G01AF19"
     ],
     [
      "Siklopiroks",
      "cid:2749",
      "ATC G01AX12"
     ],
     [
      "Silodosin",
      "cid:5312125",
      "ATC G04CA04"
     ],
     [
      "Siproteron",
      "cid:5284537",
      "ATC G03HA01"
     ],
     [
      "Sulproston",
      "cid:5312153",
      "ATC G02AD05"
     ],
     [
      "Terazosin",
      "cid:5401",
      "ATC G04CA03"
     ],
     [
      "Tergurid",
      "cid:443951",
      "ATC G02CB06"
     ],
     [
      "Terkonazol",
      "cid:441383",
      "ATC G01AG02"
     ],
     [
      "Tibolon",
      "cid:444008",
      "ATC G03CX01"
     ],
     [
      "Tiokonazol",
      "cid:5482",
      "ATC G01AF08"
     ],
     [
      "Tiopronin",
      "cid:5483",
      "ATC G04BX16"
     ],
     [
      "Tolterodin",
      "cid:443879",
      "ATC G04BD07"
     ],
     [
      "Ulipristal",
      "cid:13559281",
      "ATC G03AD02"
     ]
    ]
   },
   {
    "title": "H · Sistemik hormonal ilaçlar",
    "items": [
     [
      "Deflazakort",
      "cid:189821",
      "ATC H02AB13"
     ],
     [
      "3',5'-Diiyodo-L-tirozin",
      "cid:9305",
      "ATC H03BX01"
     ],
     [
      "Dokserkalsiferol",
      "cid:5281107",
      "ATC H05BX03"
     ],
     [
      "Fluokortolon",
      "cid:9053",
      "ATC H02AB03"
     ],
     [
      "Karbimazol",
      "cid:31072",
      "ATC H03BB01"
     ],
     [
      "Kortivazol",
      "cid:66249",
      "ATC H02AB17"
     ],
     [
      "Meprednizon",
      "cid:5284587",
      "ATC H02AB15"
     ],
     [
      "Metiltiyurasil",
      "cid:667493",
      "ATC H03BA01"
     ],
     [
      "Parametason",
      "cid:5875",
      "ATC H02AB05"
     ],
     [
      "Tiratrikol",
      "cid:5803",
      "ATC H03AA04"
     ],
     [
      "Trilostan",
      "cid:656583",
      "ATC H02CA01"
     ]
    ]
   },
   {
    "title": "J · Sistemik enfeksiyon ilaçları",
    "items": [
     [
      "Adefovir dipivoksil",
      "cid:60871",
      "ATC J05AF08"
     ],
     [
      "Amdinosilin",
      "cid:36273",
      "ATC J01CA11"
     ],
     [
      "Amitiyozon",
      "cid:9568512",
      "ATC J04AK07"
     ],
     [
      "Amprenavir",
      "cid:65016",
      "ATC J05AE05"
     ],
     [
      "Arbekasin",
      "cid:68682",
      "ATC J01GB12"
     ],
     [
      "Aspoksisilin",
      "cid:71961",
      "ATC J01CA19"
     ],
     [
      "Azlosilin",
      "cid:6479523",
      "ATC J01CA09"
     ],
     [
      "Bakampisilin",
      "cid:441397",
      "ATC J01CA06"
     ],
     [
      "Biapenem",
      "cid:71339",
      "ATC J01DH05"
     ],
     [
      "Boseprevir",
      "cid:10324367",
      "ATC J05AP03"
     ],
     [
      "Brivudin",
      "cid:446727",
      "ATC J05AB15"
     ],
     [
      "Dasabuvir",
      "cid:56640146",
      "ATC J05AP09"
     ],
     [
      "Delamanid",
      "cid:6480466",
      "ATC J04AK06"
     ],
     [
      "Delavirdin",
      "cid:5625",
      "ATC J05AG02"
     ],
     [
      "Dibekasin",
      "cid:470999",
      "ATC J01GB09"
     ],
     [
      "Didanozin",
      "cid:135398739",
      "ATC J05AF02"
     ],
     [
      "Dideoksisitidin",
      "cid:24066",
      "ATC J05AF03"
     ],
     [
      "Doripenem",
      "cid:73303",
      "ATC J01DH04"
     ],
     [
      "Elvitegravir",
      "cid:5277135",
      "ATC J05AX11"
     ],
     [
      "Enoksasin",
      "cid:3229",
      "ATC J01MA04"
     ],
     [
      "Etravirin",
      "cid:193962",
      "ATC J05AG04"
     ],
     [
      "Fenetisilin",
      "cid:272833",
      "ATC J01CE05"
     ],
     [
      "Fleroksasin",
      "cid:3357",
      "ATC J01MA08"
     ],
     [
      "Fosamprenavir",
      "cid:131536",
      "ATC J05AE07"
     ],
     [
      "Fosfonoasetik asit",
      "cid:546",
      "ATC J05AD02"
     ],
     [
      "Garenoksasin",
      "cid:124093",
      "ATC J01MA19"
     ],
     [
      "Gemifloksasin",
      "cid:9571107",
      "ATC J01MA15"
     ],
     [
      "Grepafloksasin",
      "cid:72474",
      "ATC J01MA11"
     ],
     [
      "Kanamisin B",
      "cid:439318",
      "ATC J01GB13"
     ],
     [
      "Karbenisilin",
      "cid:20824",
      "ATC J01CA03"
     ],
     [
      "Letermovir",
      "cid:45138674",
      "ATC J05AX18"
     ],
     [
      "Lorakarbef",
      "cid:5284585",
      "ATC J01DC08"
     ],
     [
      "Maribavir",
      "cid:471161",
      "ATC J05AX10"
     ],
     [
      "Mezlosilin",
      "cid:656511",
      "ATC J01CA10"
     ],
     [
      "Nafsilin",
      "cid:8982",
      "ATC J01CF06"
     ],
     [
      "Nelfinavir",
      "cid:64143",
      "ATC J05AE04"
     ],
     [
      "Nitroksolin",
      "cid:19910",
      "ATC J01XX07"
     ],
     [
      "Pefloksasin",
      "cid:51081",
      "ATC J01MA03"
     ],
     [
      "Pensiklovir",
      "cid:135398748",
      "ATC J05AB13"
     ],
     [
      "Peramivir",
      "cid:154234",
      "ATC J05AH03"
     ],
     [
      "Pipemidik asit",
      "cid:4831",
      "ATC J01MB04"
     ],
     [
      "Pivmesilinam",
      "cid:115163",
      "ATC J01CA08"
     ],
     [
      "Plekonaril",
      "cid:1684",
      "ATC J05AX06"
     ],
     [
      "Protionamid",
      "cid:666418",
      "ATC J04AD01"
     ],
     [
      "Rilpivirin",
      "cid:6451164",
      "ATC J05AG05"
     ],
     [
      "Sefadroksil",
      "cid:47965",
      "ATC J01DB05"
     ],
     [
      "Sefaloridin",
      "cid:5773",
      "ATC J01DB02"
     ],
     [
      "Sefalotin",
      "cid:6024",
      "ATC J01DB03"
     ],
     [
      "Sefamandol",
      "cid:456255",
      "ATC J01DC03"
     ],
     [
      "Sefapirin",
      "cid:30699",
      "ATC J01DB08"
     ],
     [
      "Sefatrizin",
      "cid:6410758",
      "ATC J01DB07"
     ],
     [
      "Sefditoren",
      "cid:9870843",
      "ATC J01DD16"
     ],
     [
      "Sefmenoksim",
      "cid:9570757",
      "ATC J01DD05"
     ],
     [
      "Sefmetazol",
      "cid:42008",
      "ATC J01DC09"
     ],
     [
      "Sefodizim",
      "cid:5361871",
      "ATC J01DD09"
     ],
     [
      "Sefoksitin",
      "cid:441199",
      "ATC J01DC01"
     ],
     [
      "Sefonisid",
      "cid:43594",
      "ATC J01DC06"
     ],
     [
      "Sefoperazon",
      "cid:44187",
      "ATC J01DD12"
     ],
     [
      "Seforanid",
      "cid:43507",
      "ATC J01DC11"
     ],
     [
      "Sefotiam",
      "cid:43708",
      "ATC J01DC07"
     ],
     [
      "Sefpirom",
      "cid:5479539",
      "ATC J01DE02"
     ],
     [
      "Sefradin",
      "cid:38103",
      "ATC J01DB09"
     ],
     [
      "Sefsulodin",
      "cid:656575",
      "ATC J01DD03"
     ],
     [
      "Seftibuten",
      "cid:5282242",
      "ATC J01DD14"
     ],
     [
      "Seftizoksim",
      "cid:6533629",
      "ATC J01DD07"
     ],
     [
      "Sidofovir",
      "cid:60613",
      "ATC J05AB12"
     ],
     [
      "Sinoksasin",
      "cid:2762",
      "ATC J01MB06"
     ],
     [
      "Sitafloksasin",
      "cid:461399",
      "ATC J01MA21"
     ],
     [
      "Sizomisin",
      "cid:36119",
      "ATC J01GB08"
     ],
     [
      "Sparfloksasin",
      "cid:60464",
      "ATC J01MA09"
     ],
     [
      "Sultamisilin",
      "cid:444022",
      "ATC J01CR04"
     ],
     [
      "Sülfadimetoksin",
      "cid:5323",
      "ATC J01ED01"
     ],
     [
      "Sülfalen",
      "cid:9047",
      "ATC J01ED02"
     ],
     [
      "Sülfamerazin",
      "cid:5325",
      "ATC J01ED07"
     ],
     [
      "Sülfameter",
      "cid:5326",
      "ATC J01ED04"
     ],
     [
      "Sülfametoksipiridazin",
      "cid:5330",
      "ATC J01ED05"
     ],
     [
      "Sülfapiridin",
      "cid:5336",
      "ATC J01EB04"
     ],
     [
      "Sülfizomidin",
      "cid:5343",
      "ATC J01EB01"
     ],
     [
      "Telbivudin",
      "cid:159269",
      "ATC J05AF11"
     ],
     [
      "Temafloksasin",
      "cid:60021",
      "ATC J01MA05"
     ],
     [
      "Temosilin",
      "cid:171758",
      "ATC J01CA17"
     ],
     [
      "Tenofovir alafenamit",
      "cid:9574768",
      "ATC J05AF13"
     ],
     [
      "Tikarsilin",
      "cid:36921",
      "ATC J01CA13"
     ],
     [
      "Tiloron",
      "cid:5475",
      "ATC J05AX19"
     ],
     [
      "Tipranavir",
      "cid:54682461",
      "ATC J05AE09"
     ],
     [
      "Tosufloksasin",
      "cid:5517",
      "ATC J01MA22"
     ],
     [
      "Umifenovir",
      "cid:131411",
      "ATC J05AX13"
     ],
     [
      "Urobaktam",
      "cid:135398736",
      "ATC J01DF01"
     ],
     [
      "Valgansiklovir",
      "cid:135413535",
      "ATC J05AB14"
     ]
    ]
   },
   {
    "title": "L · Kanser ve bağışıklık ilaçları",
    "items": [
     [
      "Abemaciclib",
      "cid:46220502",
      "ATC L01EF03"
     ],
     [
      "Afatinib",
      "cid:10184653",
      "ATC L01XE13"
     ],
     [
      "Aksitinib",
      "cid:6450551",
      "ATC L01XE17"
     ],
     [
      "Alektinib",
      "cid:49806720",
      "ATC L01ED03"
     ],
     [
      "Alitretinoin",
      "cid:449171",
      "ATC L01XX22"
     ],
     [
      "Amrubisin",
      "cid:3035016",
      "ATC L01DB10"
     ],
     [
      "Amsakrin",
      "cid:2179",
      "ATC L01XX01"
     ],
     [
      "Anagrelid",
      "cid:135409400",
      "ATC L01XX35"
     ],
     [
      "Apalutamit",
      "cid:24872560",
      "ATC L02BB05"
     ],
     [
      "Apremilast",
      "cid:11561674",
      "ATC L04AA32"
     ],
     [
      "5-Aza-2'-deoksisitidin",
      "cid:451668",
      "ATC L01BC08"
     ],
     [
      "Azasitidin",
      "cid:9444",
      "ATC L01BC07"
     ],
     [
      "Beksaroten",
      "cid:82146",
      "ATC L01XX25"
     ],
     [
      "Belinostat",
      "cid:6918638",
      "ATC L01XH04"
     ],
     [
      "Binimetinib",
      "cid:10288191",
      "ATC L01EE03"
     ],
     [
      "Bosutinib",
      "cid:5328940",
      "ATC L01XE14"
     ],
     [
      "Cabozantinib",
      "cid:25102847",
      "ATC L01XE26"
     ],
     [
      "Dabrafenib",
      "cid:44462760",
      "ATC L01XE23"
     ],
     [
      "Dakomitinib",
      "cid:11511120",
      "ATC L01EB07"
     ],
     [
      "Demekolsin",
      "cid:220401",
      "ATC L01CC01"
     ],
     [
      "Enasidenib",
      "cid:89683805",
      "ATC L01XX59"
     ],
     [
      "Enkorafenib",
      "cid:50922675",
      "ATC L01EC03"
     ],
     [
      "Estramustin",
      "cid:259331",
      "ATC L01XX11"
     ],
     [
      "Floksuridin",
      "cid:5790",
      "ATC L01BC09"
     ],
     [
      "Formestan",
      "cid:11273",
      "ATC L02BG02"
     ],
     [
      "Fotemustin",
      "cid:104799",
      "ATC L01AD05"
     ],
     [
      "İdarubisin",
      "cid:42890",
      "ATC L01DB06"
     ],
     [
      "İdelalisib",
      "cid:11625818",
      "ATC L01XX47"
     ],
     [
      "İkotinib",
      "cid:22024915",
      "ATC L01XE48"
     ],
     [
      "İksabepilon",
      "cid:6445540",
      "ATC L01DC04"
     ],
     [
      "Karbokuon",
      "cid:2569",
      "ATC L01AC03"
     ],
     [
      "Karmofur",
      "cid:2577",
      "ATC L01BC04"
     ],
     [
      "Kladribin",
      "cid:20279",
      "ATC L04AA40"
     ],
     [
      "Klofarabin",
      "cid:119182",
      "ATC L01BB06"
     ],
     [
      "Kobimetinib",
      "cid:16222096",
      "ATC L01EE02"
     ],
     [
      "Krizotinib",
      "cid:11626560",
      "ATC L01XE16"
     ],
     [
      "Lenvatinib",
      "cid:9823820",
      "ATC L01EX08"
     ],
     [
      "Lonidamin",
      "cid:39562",
      "ATC L01XX07"
     ],
     [
      "Lorlatinib",
      "cid:71731823",
      "ATC L01ED05"
     ],
     [
      "Masitinib",
      "cid:10074640",
      "ATC L01XE22"
     ],
     [
      "Mekloretamin",
      "cid:4033",
      "ATC L01AA05"
     ],
     [
      "Metil aminolevulinat",
      "cid:157922",
      "ATC L01XD03"
     ],
     [
      "Midostaurin",
      "cid:9829523",
      "ATC L01XE39"
     ],
     [
      "Mitobronitol",
      "cid:656655",
      "ATC L01AX01"
     ],
     [
      "Mitoguazon",
      "cid:5351154",
      "ATC L01XX16"
     ],
     [
      "Nelarabin",
      "cid:3011155",
      "ATC L01BB07"
     ],
     [
      "Neratinib",
      "cid:9915743",
      "ATC L01XE45"
     ],
     [
      "Nilutamid",
      "cid:4493",
      "ATC L02BB02"
     ],
     [
      "Nimustin",
      "cid:39214",
      "ATC L01AD06"
     ],
     [
      "Nintedanib",
      "cid:135423438",
      "ATC L01EX09"
     ],
     [
      "Niraparib",
      "cid:24958200",
      "ATC L01XX54"
     ],
     [
      "Omasetaksin mepesuksinat",
      "cid:285033",
      "ATC L01XX40"
     ],
     [
      "Ozanimod",
      "cid:52938427",
      "ATC L04AA38"
     ],
     [
      "Panobinostat",
      "cid:6918837",
      "ATC L01XX42"
     ],
     [
      "Pazopanib",
      "cid:10113978",
      "ATC L01XE11"
     ],
     [
      "Pemetreksed",
      "cid:135410875",
      "ATC L01BA04"
     ],
     [
      "Pentostatin",
      "cid:439693",
      "ATC L01XX08"
     ],
     [
      "Piksantron",
      "cid:134019",
      "ATC L01DB11"
     ],
     [
      "Pipobroman",
      "cid:4842",
      "ATC L01AX02"
     ],
     [
      "Pleriksafor",
      "cid:65015",
      "ATC L03AX16"
     ],
     [
      "Pomalidomit",
      "cid:134780",
      "ATC L04AX06"
     ],
     [
      "Ponatinib",
      "cid:24826799",
      "ATC L01XE24"
     ],
     [
      "Pralatreksat",
      "cid:148121",
      "ATC L01BA05"
     ],
     [
      "Prednimustin",
      "cid:34457",
      "ATC L01AA08"
     ],
     [
      "Raltitreksed",
      "cid:135400182",
      "ATC L01BA03"
     ],
     [
      "Ranimustin",
      "cid:71741",
      "ATC L01AD07"
     ],
     [
      "Regorafenib",
      "cid:11167602",
      "ATC L01XE21"
     ],
     [
      "Ribosiklib",
      "cid:44631912",
      "ATC L01XE42"
     ],
     [
      "Rokinimeks",
      "cid:54676478",
      "ATC L03AX02"
     ],
     [
      "Romidepsin",
      "cid:5352062",
      "ATC L01XX39"
     ],
     [
      "Rukaparib",
      "cid:9931954",
      "ATC L01XX55"
     ],
     [
      "Ruksolitinib",
      "cid:25126798",
      "ATC L01XE18"
     ],
     [
      "Sediranib",
      "cid:9933475",
      "ATC L01EK02"
     ],
     [
      "Semustin",
      "cid:5198",
      "ATC L01AD03"
     ],
     [
      "Seritinib",
      "cid:57379345",
      "ATC L01XE28"
     ],
     [
      "Sonidegib",
      "cid:24775005",
      "ATC L01XX48"
     ],
     [
      "Talazoparib",
      "cid:135565082",
      "ATC L01XX60"
     ],
     [
      "Tegafur",
      "cid:5386",
      "ATC L01BC03"
     ],
     [
      "Tenipozit",
      "cid:452548",
      "ATC L01CB02"
     ],
     [
      "Tiazofurin",
      "cid:457954",
      "ATC L01XX18"
     ],
     [
      "Tivozanib",
      "cid:9911830",
      "ATC L01XE34"
     ],
     [
      "Tiyotepa",
      "cid:5453",
      "ATC L01AC01"
     ],
     [
      "Toremifen",
      "cid:3005573",
      "ATC L02BA02"
     ],
     [
      "Trametinib",
      "cid:11707110",
      "ATC L01XE25"
     ],
     [
      "Treosülfan",
      "cid:9882105",
      "ATC L01AB02"
     ],
     [
      "Triazikuon",
      "cid:6235",
      "ATC L01AC02"
     ],
     [
      "Trietilen glikol diglisidil eter",
      "cid:16058",
      "ATC L01AG01"
     ],
     [
      "Trofosfamit",
      "cid:65702",
      "ATC L01AA07"
     ],
     [
      "Vandetanib",
      "cid:3081361",
      "ATC L01XE12"
     ],
     [
      "Vismodegib",
      "cid:24776445",
      "ATC L01XX43"
     ],
     [
      "Vorinostat",
      "cid:5311",
      "ATC L01XX38"
     ],
     [
      "(+)-Vorozol",
      "cid:6918191",
      "ATC L02BG05"
     ],
     [
      "Zorubisin",
      "cid:57164040",
      "ATC L01DB05"
     ]
    ]
   },
   {
    "title": "M · Kas-iskelet sistemi",
    "items": [
     [
      "Alminoprofen",
      "cid:2097",
      "ATC M01AE16"
     ],
     [
      "Aseklofenak",
      "cid:71771",
      "ATC M02AA25"
     ],
     [
      "Asemetasin",
      "cid:1981",
      "ATC M01AB11"
     ],
     [
      "Ataluren",
      "cid:11219835",
      "ATC M09AX03"
     ],
     [
      "Azapropazon",
      "cid:26098",
      "ATC M01AX04"
     ],
     [
      "Benzbromaron",
      "cid:2333",
      "ATC M04AB03"
     ],
     [
      "Bufeksamak",
      "cid:2466",
      "ATC M02AA09"
     ],
     [
      "Bumadizon",
      "cid:19161",
      "ATC M01AB07"
     ],
     [
      "Droksikam",
      "cid:65679",
      "ATC M01AC04"
     ],
     [
      "Etofenamat",
      "cid:35375",
      "ATC M02AA06"
     ],
     [
      "Felbinak",
      "cid:3332",
      "ATC M02AA08"
     ],
     [
      "Fenbufen",
      "cid:3335",
      "ATC M01AE05"
     ],
     [
      "Fentiazak",
      "cid:28871",
      "ATC M02AA14"
     ],
     [
      "Feprazon",
      "cid:35455",
      "ATC M02AA16"
     ],
     [
      "Flufenamik asit",
      "cid:3371",
      "ATC M01AG03"
     ],
     [
      "İbandronat",
      "cid:60852",
      "ATC M05BA06"
     ],
     [
      "İndoprofen",
      "cid:3718",
      "ATC M01AE10"
     ],
     [
      "İpriflavon",
      "cid:3747",
      "ATC M05BX01"
     ],
     [
      "Klodronat",
      "cid:25419",
      "ATC M05BA02"
     ],
     [
      "Klormezanon",
      "cid:2717",
      "ATC M03BB02"
     ],
     [
      "Klorzoksazon",
      "cid:2733",
      "ATC M03BB03"
     ],
     [
      "Lornoksikam",
      "cid:54690031",
      "ATC M01AC05"
     ],
     [
      "Lumirakoksib",
      "cid:151166",
      "ATC M01AH06"
     ],
     [
      "Mefenesin",
      "cid:4059",
      "ATC M03BX06"
     ],
     [
      "Meklofenamik asit",
      "cid:4037",
      "ATC M02AA18"
     ],
     [
      "Mofebutazon",
      "cid:16639",
      "ATC M02AA02"
     ],
     [
      "Niflumik asit",
      "cid:4488",
      "ATC M02AA17"
     ],
     [
      "Oksaprozin",
      "cid:4614",
      "ATC M01AE12"
     ],
     [
      "Pamidronik asit",
      "cid:4674",
      "ATC M05BA03"
     ],
     [
      "Pankuronyum",
      "cid:441289",
      "ATC M03AC01"
     ],
     [
      "Parekoksib",
      "cid:119828",
      "ATC M01AH04"
     ],
     [
      "Pirprofen",
      "cid:35935",
      "ATC M01AE08"
     ],
     [
      "Prokuazon",
      "cid:31508",
      "ATC M01AX13"
     ],
     [
      "Sinkofen",
      "cid:8593",
      "ATC M04AC02"
     ],
     [
      "Sulindak",
      "cid:1548887",
      "ATC M01AB02"
     ],
     [
      "Suprofen",
      "cid:5359",
      "ATC M01AE07"
     ],
     [
      "Sülfinpirazon",
      "cid:5342",
      "ATC M04AB02"
     ],
     [
      "Tenidap",
      "cid:60712",
      "ATC M01AX23"
     ],
     [
      "Tenoksikam",
      "cid:54677971",
      "ATC M01AC02"
     ],
     [
      "Tetrazepam",
      "cid:25215",
      "ATC M03BX07"
     ],
     [
      "Tiaprofenik asit",
      "cid:5468",
      "ATC M01AE11"
     ],
     [
      "Tiludronik asit",
      "cid:60937",
      "ATC M05BA05"
     ],
     [
      "Tolazolin",
      "cid:5504",
      "ATC M02AX02"
     ],
     [
      "Tolfenamik asit",
      "cid:610479",
      "ATC M01AG02"
     ],
     [
      "Tolmetin",
      "cid:5509",
      "ATC M02AA21"
     ],
     [
      "Tolperizon",
      "cid:5511",
      "ATC M03BX04"
     ],
     [
      "Valdekoksib",
      "cid:119607",
      "ATC M01AH03"
     ],
     [
      "Zomepirak",
      "cid:5733",
      "ATC M01AB04"
     ]
    ]
   },
   {
    "title": "N · Sinir sistemi",
    "items": [
     [
      "Alfaksalon",
      "cid:104845",
      "ATC N01AX05"
     ],
     [
      "Almotriptan",
      "cid:123606",
      "ATC N02CC05"
     ],
     [
      "Alobarbital",
      "cid:5842",
      "ATC N05CA21"
     ],
     [
      "Aminopirin",
      "cid:6009",
      "ATC N02BB03"
     ],
     [
      "Anileridin",
      "cid:8944",
      "ATC N01AH05"
     ],
     [
      "Anirasetam",
      "cid:2196",
      "ATC N06BX11"
     ],
     [
      "Armodafinil",
      "cid:9690109",
      "ATC N06BA13"
     ],
     [
      "Asepromazin",
      "cid:6077",
      "ATC N05AA04"
     ],
     [
      "Asetil-L-karnitin",
      "cid:7045767",
      "ATC N06BX12"
     ],
     [
      "Benorilat",
      "cid:21102",
      "ATC N02BA10"
     ],
     [
      "Benperidol",
      "cid:16363",
      "ATC N05AD07"
     ],
     [
      "Betanekol",
      "cid:2370",
      "ATC N07AB02"
     ],
     [
      "Brivarasetam",
      "cid:9837243",
      "ATC N03AX23"
     ],
     [
      "Bromovalerilurea",
      "cid:2447",
      "ATC N05CM03"
     ],
     [
      "Bromperidol",
      "cid:2448",
      "ATC N05AD06"
     ],
     [
      "Brotizolam",
      "cid:2451",
      "ATC N05CD09"
     ],
     [
      "Butorfanol",
      "cid:5361092",
      "ATC N02AF01"
     ],
     [
      "Dekstromoramit",
      "cid:92943",
      "ATC N02AC01"
     ],
     [
      "Dezozin",
      "cid:3033053",
      "ATC N02AX03"
     ],
     [
      "3,4-Diaminopiridin",
      "cid:5918",
      "ATC N07XX05"
     ],
     [
      "Dibenzepin",
      "cid:9419",
      "ATC N06AA08"
     ],
     [
      "Diflunisal",
      "cid:3059",
      "ATC N02BA11"
     ],
     [
      "Dihidroergotamin",
      "cid:10531",
      "ATC N02CA01"
     ],
     [
      "2-(Dimetilamino)etanol",
      "cid:7902",
      "ATC N06BX04"
     ],
     [
      "Eletriptan",
      "cid:77993",
      "ATC N02CC06"
     ],
     [
      "Eszopiklon",
      "cid:969472",
      "ATC N05CF04"
     ],
     [
      "Etenzamid",
      "cid:3282",
      "ATC N02BA07"
     ],
     [
      "Etidokain",
      "cid:37497",
      "ATC N01BB07"
     ],
     [
      "(+-)-Etopropazin",
      "cid:3290",
      "ATC N04AA05"
     ],
     [
      "Ezogabin",
      "cid:121892",
      "ATC N03AX21"
     ],
     [
      "Felbamat",
      "cid:3331",
      "ATC N03AX10"
     ],
     [
      "Fenasemit",
      "cid:4753",
      "ATC N03AX07"
     ],
     [
      "Fenoperidin",
      "cid:11226",
      "ATC N01AH04"
     ],
     [
      "Fluanizon",
      "cid:15139",
      "ATC N05AD09"
     ],
     [
      "Flunarizine",
      "cid:941361",
      "ATC N07CA03"
     ],
     [
      "Flupentiksol",
      "cid:5281881",
      "ATC N05AF01"
     ],
     [
      "Flupirtin",
      "cid:53276",
      "ATC N02BG07"
     ],
     [
      "Fluspirilen",
      "cid:3396",
      "ATC N05AG01"
     ],
     [
      "Fosfenitoin",
      "cid:56339",
      "ATC N03AB05"
     ],
     [
      "Gepiron",
      "cid:55191",
      "ATC N06AX19"
     ],
     [
      "Gliserofosforilkolin",
      "cid:657272",
      "ATC N07AX02"
     ],
     [
      "Glutetimit",
      "cid:3487",
      "ATC N05CE01"
     ],
     [
      "Halazepam",
      "cid:31640",
      "ATC N05BA13"
     ],
     [
      "Heksobarbital",
      "cid:3608",
      "ATC N05CA16"
     ],
     [
      "Hogar",
      "cid:6488",
      "ATC N05CM04"
     ],
     [
      "İloperidon",
      "cid:71360",
      "ATC N05AX14"
     ],
     [
      "İprindol",
      "cid:21722",
      "ATC N06AA13"
     ],
     [
      "İproniazid",
      "cid:3748",
      "ATC N06AF05"
     ],
     [
      "İzokarboksazid",
      "cid:3759",
      "ATC N06AF01"
     ],
     [
      "Ketobemidon",
      "cid:10101",
      "ATC N02AB01"
     ],
     [
      "Klometiazol",
      "cid:10783",
      "ATC N05CM02"
     ],
     [
      "Klopentiksol",
      "cid:12454",
      "ATC N05AF02"
     ],
     [
      "Kloroprokain",
      "cid:8612",
      "ATC N01BA04"
     ],
     [
      "Kuazepam",
      "cid:4999",
      "ATC N05CD10"
     ],
     [
      "Lakinimod",
      "cid:54677946",
      "ATC N07XX10"
     ],
     [
      "Levobupivakain",
      "cid:92253",
      "ATC N01BB10"
     ],
     [
      "Levosulpirid",
      "cid:688272",
      "ATC N05AL07"
     ],
     [
      "Lisurid",
      "cid:28864",
      "ATC N02CA07"
     ],
     [
      "Lofeksidin",
      "cid:30668",
      "ATC N07BC04"
     ],
     [
      "Lofepramin",
      "cid:3947",
      "ATC N06AA07"
     ],
     [
      "Loksapin",
      "cid:3964",
      "ATC N05AH01"
     ],
     [
      "Loprazolam",
      "cid:3033860",
      "ATC N05CD11"
     ],
     [
      "Lora",
      "cid:19094",
      "ATC N05CC02"
     ],
     [
      "Lormetazepam",
      "cid:13314",
      "ATC N05CD06"
     ],
     [
      "Med.21724, kompund benztropin",
      "cid:1201549",
      "ATC N04AC01"
     ],
     [
      "Medazepam",
      "cid:4041",
      "ATC N05BA03"
     ],
     [
      "Mefenitoin",
      "cid:4060",
      "ATC N03AB04"
     ],
     [
      "Mefenoksalon",
      "cid:6257",
      "ATC N05BX01"
     ],
     [
      "Mefobarbital",
      "cid:8271",
      "ATC N03AA01"
     ],
     [
      "Meklofenoksat",
      "cid:4039",
      "ATC N06BX01"
     ],
     [
      "Melevodopa",
      "cid:23497",
      "ATC N04BA04"
     ],
     [
      "Melperon",
      "cid:15387",
      "ATC N05AD03"
     ],
     [
      "Meptazinol",
      "cid:41049",
      "ATC N02AX05"
     ],
     [
      "Mesoridazin",
      "cid:4078",
      "ATC N05AC03"
     ],
     [
      "Metamfetamin",
      "cid:10836",
      "ATC N06BA03"
     ],
     [
      "Metiprilon",
      "cid:4162",
      "ATC N05CE02"
     ],
     [
      "Metisergid",
      "cid:9681",
      "ATC N02CA04"
     ],
     [
      "Metoheksital",
      "cid:9034",
      "ATC N05CA15"
     ],
     [
      "Metsuksimit",
      "cid:6476",
      "ATC N03AD03"
     ],
     [
      "Molindon",
      "cid:23897",
      "ATC N05AE02"
     ],
     [
      "Msi-186",
      "cid:4021",
      "ATC N07XX14"
     ],
     [
      "Nalmefen",
      "cid:5284594",
      "ATC N07BB05"
     ],
     [
      "Nefazodon",
      "cid:4449",
      "ATC N06AX06"
     ],
     [
      "Nefopam",
      "cid:4450",
      "ATC N02BG06"
     ],
     [
      "Nialamit",
      "cid:4472",
      "ATC N06AF02"
     ],
     [
      "Nikotin",
      "cid:942",
      "ATC N07BA01"
     ],
     [
      "Nomifensin",
      "cid:4528",
      "ATC N06AX04"
     ],
     [
      "Oksipertin",
      "cid:4640",
      "ATC N05AE01"
     ],
     [
      "Oksirasetam",
      "cid:4626",
      "ATC N06BX07"
     ],
     [
      "Orfenadrin",
      "cid:4601",
      "ATC N04AB02"
     ],
     [
      "Penfluridol",
      "cid:33630",
      "ATC N05AG03"
     ],
     [
      "Perampanel",
      "cid:9924495",
      "ATC N03AX22"
     ],
     [
      "Perazin",
      "cid:4744",
      "ATC N05AB10"
     ],
     [
      "Pergolid",
      "cid:47811",
      "ATC N04BC02"
     ],
     [
      "Pimavanserin",
      "cid:10071196",
      "ATC N05AX17"
     ],
     [
      "Pipamperon",
      "cid:4830",
      "ATC N05AD05"
     ],
     [
      "Piribedil",
      "cid:4850",
      "ATC N04BC08"
     ],
     [
      "Piritinol",
      "cid:14190",
      "ATC N06BX02"
     ],
     [
      "Piritramit",
      "cid:9331",
      "ATC N02AC03"
     ],
     [
      "Pizotifen",
      "cid:27400",
      "ATC N02CX01"
     ],
     [
      "Prazepam",
      "cid:4890",
      "ATC N05BA11"
     ],
     [
      "Promazin",
      "cid:4926",
      "ATC N05AA03"
     ],
     [
      "Propanidid",
      "cid:15004",
      "ATC N01AX04"
     ],
     [
      "Propentofilin",
      "cid:4938",
      "ATC N06BC02"
     ],
     [
      "Propifenazon",
      "cid:3778",
      "ATC N02BB04"
     ],
     [
      "Prosiklidin",
      "cid:4919",
      "ATC N04AA04"
     ],
     [
      "Protipendil",
      "cid:14670",
      "ATC N05AX07"
     ],
     [
      "Protriptilin",
      "cid:4976",
      "ATC N06AA11"
     ],
     [
      "Ramelteon",
      "cid:208902",
      "ATC N05CH02"
     ],
     [
      "Remoksiprid",
      "cid:54477",
      "ATC N05AL04"
     ],
     [
      "Rotigotin",
      "cid:59227",
      "ATC N04BC09"
     ],
     [
      "Rufinamid",
      "cid:129228",
      "ATC N03AF03"
     ],
     [
      "Safinamit",
      "cid:131682",
      "ATC N04BD03"
     ],
     [
      "Salisilamit",
      "cid:5147",
      "ATC N02BA05"
     ],
     [
      "Salsalat",
      "cid:5161",
      "ATC N02BA06"
     ],
     [
      "Sekobarbital",
      "cid:5193",
      "ATC N05CA06"
     ],
     [
      "(+-)-Selegilin",
      "cid:5195",
      "ATC N04BD01"
     ],
     [
      "Sertindol",
      "cid:60149",
      "ATC N05AE03"
     ],
     [
      "Siklobarbital",
      "cid:5838",
      "ATC N05CA10"
     ],
     [
      "Sinnarizin",
      "cid:1547484",
      "ATC N07CA02"
     ],
     [
      "Sitikolin",
      "cid:13804",
      "ATC N06BX06"
     ],
     [
      "Stiripentol",
      "cid:5311454",
      "ATC N03AX17"
     ],
     [
      "Sultiyam",
      "cid:5356",
      "ATC N03AX03"
     ],
     [
      "Sultoprid",
      "cid:5357",
      "ATC N05AL02"
     ],
     [
      "Tafamidis",
      "cid:11001318",
      "ATC N07XX08"
     ],
     [
      "Tetrabenazin",
      "cid:6018",
      "ATC N07XX06"
     ],
     [
      "Tiaprid",
      "cid:5467",
      "ATC N05AL03"
     ],
     [
      "Tiotiksen",
      "cid:941651",
      "ATC N05AF04"
     ],
     [
      "Tolkapon",
      "cid:4659569",
      "ATC N04BX01"
     ],
     [
      "Trifluperidol",
      "cid:5567",
      "ATC N05AD02"
     ],
     [
      "Triflupromazin",
      "cid:5568",
      "ATC N05AA05"
     ],
     [
      "Triklofos",
      "cid:5563",
      "ATC N05CM07"
     ],
     [
      "Trimetadion",
      "cid:5576",
      "ATC N03AC02"
     ],
     [
      "Viloksazin",
      "cid:5666",
      "ATC N06AX09"
     ],
     [
      "Vinil eter",
      "cid:8024",
      "ATC N01AA02"
     ],
     [
      "Vinposetin",
      "cid:443955",
      "ATC N06BX18"
     ],
     [
      "Zaleplon",
      "cid:5719",
      "ATC N05CF03"
     ],
     [
      "Zimelidin",
      "cid:5365247",
      "ATC N06AB02"
     ],
     [
      "Zolmitriptan",
      "cid:60857",
      "ATC N02CC03"
     ],
     [
      "Zotepin",
      "cid:5736",
      "ATC N05AX11"
     ]
    ]
   },
   {
    "title": "P · Parazit ilaçları, böcek kovucular",
    "items": [
     [
      "Biguanid",
      "cid:5939",
      "ATC P01BB"
     ],
     [
      "Bitiyonol",
      "cid:2406",
      "ATC P02BX01"
     ],
     [
      "2-Etil-1,3-heksanediol",
      "cid:7211",
      "ATC P03BX06"
     ],
     [
      "Halofantrin",
      "cid:37393",
      "ATC P01BX01"
     ],
     [
      "Nifurtimoks",
      "cid:6842999",
      "ATC P01CC01"
     ],
     [
      "Nimorazol",
      "cid:23009",
      "ATC P01AB06"
     ],
     [
      "Niridazol",
      "cid:6093",
      "ATC P02BX02"
     ],
     [
      "Nitazoksanid",
      "cid:41684",
      "ATC P01AX11"
     ],
     [
      "Npk80142",
      "cid:6918483",
      "ATC P01BE05"
     ],
     [
      "Ornidazol",
      "cid:28061",
      "ATC P01AB03"
     ],
     [
      "Proguanil",
      "cid:6178111",
      "ATC P01BB01"
     ],
     [
      "Trimetreksat",
      "cid:5583",
      "ATC P01AX07"
     ]
    ]
   },
   {
    "title": "R · Solunum sistemi",
    "items": [
     [
      "Akrivastin",
      "cid:5284514",
      "ATC R06AX18"
     ],
     [
      "Almitrin",
      "cid:33887",
      "ATC R07AB07"
     ],
     [
      "Antazolin",
      "cid:2200",
      "ATC R06AX05"
     ],
     [
      "Astemizol",
      "cid:2247",
      "ATC R06AX11"
     ],
     [
      "Azatadin",
      "cid:19861",
      "ATC R06AX09"
     ],
     [
      "Bambuterol",
      "cid:54766",
      "ATC R03CC12"
     ],
     [
      "Bemegrid",
      "cid:2310",
      "ATC R07AB05"
     ],
     [
      "Benzetonyum",
      "cid:2335",
      "ATC R02AA09"
     ],
     [
      "Bitolterol",
      "cid:35330",
      "ATC R03AC17"
     ],
     [
      "Bromfeniramin",
      "cid:6834",
      "ATC R06AB01"
     ],
     [
      "Deksklorfeniramin",
      "cid:33036",
      "ATC R06AB02"
     ],
     [
      "(+-)-Dimetinden",
      "cid:21855",
      "ATC R06AB03"
     ],
     [
      "Diprofilin",
      "cid:3182",
      "ATC R03DA01"
     ],
     [
      "Doksapram",
      "cid:3156",
      "ATC R07AB01"
     ],
     [
      "Feniramin",
      "cid:4761",
      "ATC R06AB05"
     ],
     [
      "Fenoterol",
      "cid:3343",
      "ATC R03CC04"
     ],
     [
      "Fenspirid",
      "cid:3344",
      "ATC R03DX03"
     ],
     [
      "Flunisolid",
      "cid:82153",
      "ATC R03BA03"
     ],
     [
      "Flutikason furoat",
      "cid:9854489",
      "ATC R03BA09"
     ],
     [
      "Heksoprenalin",
      "cid:3609",
      "ATC R03CC05"
     ],
     [
      "İbudilast",
      "cid:3671",
      "ATC R03DC04"
     ],
     [
      "İndakaterol",
      "cid:6918554",
      "ATC R03AC18"
     ],
     [
      "İvakaftor",
      "cid:16220172",
      "ATC R07AX02"
     ],
     [
      "İzoetarin",
      "cid:3762",
      "ATC R03CC06"
     ],
     [
      "Karbosistein",
      "cid:193653",
      "ATC R05CB03"
     ],
     [
      "Klemastin",
      "cid:26987",
      "ATC R06AA04"
     ],
     [
      "Mekitazin",
      "cid:4066",
      "ATC R06AD07"
     ],
     [
      "Metapirilen",
      "cid:4098",
      "ATC R06AC05"
     ],
     [
      "Metaproterenol",
      "cid:4086",
      "ATC R03CB03"
     ],
     [
      "Mizolastin",
      "cid:65906",
      "ATC R06AX25"
     ],
     [
      "Oksatomit",
      "cid:4615",
      "ATC R06AE06"
     ],
     [
      "Pentilenetetrazol",
      "cid:5917",
      "ATC R07AB03"
     ],
     [
      "Pentoksiverin",
      "cid:2562",
      "ATC R05DB05"
     ],
     [
      "Pirbuterol",
      "cid:4845",
      "ATC R03CC07"
     ],
     [
      "Pirilamin",
      "cid:4992",
      "ATC R06AC01"
     ],
     [
      "Pranlukast",
      "cid:4887",
      "ATC R03DC02"
     ],
     [
      "Prokaterol free baz",
      "cid:688561",
      "ATC R03CC08"
     ],
     [
      "Proksifilin",
      "cid:4977",
      "ATC R03DA03"
     ],
     [
      "Reproterol",
      "cid:25654",
      "ATC R03CC14"
     ],
     [
      "Roflumilast",
      "cid:449193",
      "ATC R03DX07"
     ],
     [
      "Rupatadin",
      "cid:133017",
      "ATC R06AX28"
     ],
     [
      "Setilpiridinyum",
      "cid:2683",
      "ATC R02AA06"
     ],
     [
      "Setiltrimetilamonyum",
      "cid:2681",
      "ATC R02AA17"
     ],
     [
      "Siklesonid",
      "cid:6918155",
      "ATC R03BA08"
     ],
     [
      "Terfenadin",
      "cid:5405",
      "ATC R06AX12"
     ],
     [
      "Tietilperazin",
      "cid:5440",
      "ATC R06AD03"
     ],
     [
      "(+-)-Trimeprazin",
      "cid:5574",
      "ATC R06AD01"
     ],
     [
      "Trimetobenzamid",
      "cid:5577",
      "ATC R06AA10"
     ],
     [
      "Tripelennamin",
      "cid:5587",
      "ATC R06AC04"
     ],
     [
      "Triprolidin",
      "cid:5282443",
      "ATC R06AX07"
     ],
     [
      "Tulobuterol",
      "cid:5606",
      "ATC R03CC11"
     ],
     [
      "Zafirlukast",
      "cid:5717",
      "ATC R03DC01"
     ]
    ]
   },
   {
    "title": "S · Duyu organları",
    "items": [
     [
      "Apraklonidin",
      "cid:2216",
      "ATC S01EA03"
     ],
     [
      "Bimatoprost",
      "cid:5311027",
      "ATC S01EE03"
     ],
     [
      "Brimonidin",
      "cid:2435",
      "ATC S01EA05"
     ],
     [
      "Brinzolamid",
      "cid:68844",
      "ATC S01EC04"
     ],
     [
      "Bromfenak",
      "cid:60726",
      "ATC S01BC11"
     ],
     [
      "Dekspantenol",
      "cid:131204",
      "ATC S01XA12"
     ],
     [
      "Desonid",
      "cid:5311066",
      "ATC S01BA11"
     ],
     [
      "Diizopropil fluorofosfat",
      "cid:5936",
      "ATC S01EB07"
     ],
     [
      "Diklorfenamit",
      "cid:3038",
      "ATC S01EC02"
     ],
     [
      "Dipivefrin",
      "cid:3105",
      "ATC S01EA02"
     ],
     [
      "Dorzolamit",
      "cid:5284549",
      "ATC S01EC03"
     ],
     [
      "Epinastin",
      "cid:3241",
      "ATC S01GX10"
     ],
     [
      "Fluorometolon",
      "cid:9878",
      "ATC S01CB05"
     ],
     [
      "Fluosinolon asetonid",
      "cid:6215",
      "ATC S02BA08"
     ],
     [
      "Gatifloksasin",
      "cid:5379",
      "ATC S01AE06"
     ],
     [
      "Guaiazulen",
      "cid:3515",
      "ATC S01XA01"
     ],
     [
      "Guanetidin",
      "cid:3518",
      "ATC S01EX01"
     ],
     [
      "Heksamidin",
      "cid:65130",
      "ATC S03AA05"
     ],
     [
      "Homatropin",
      "cid:5282593",
      "ATC S01FA05"
     ],
     [
      "İbopamin",
      "cid:68555",
      "ATC S01FB03"
     ],
     [
      "İdoksuridin",
      "cid:5905",
      "ATC S01AD01"
     ],
     [
      "Karteolol",
      "cid:2583",
      "ATC S01ED05"
     ],
     [
      "Kliokinol",
      "cid:2788",
      "ATC S02AA05"
     ],
     [
      "Levobunolol",
      "cid:39468",
      "ATC S01ED03"
     ],
     [
      "Lomefloksasin",
      "cid:3948",
      "ATC S01AE04"
     ],
     [
      "Loteprednol etabonat",
      "cid:444025",
      "ATC S01BA14"
     ],
     [
      "Medrison",
      "cid:247839",
      "ATC S01BA08"
     ],
     [
      "Metazolamid",
      "cid:4100",
      "ATC S01EC05"
     ],
     [
      "N-Metilskopolamin",
      "cid:71183",
      "ATC S01FA03"
     ],
     [
      "Metipranolol",
      "cid:31477",
      "ATC S01ED04"
     ],
     [
      "Nedokromil",
      "cid:50294",
      "ATC S01GX04"
     ],
     [
      "Nepafenak",
      "cid:151075",
      "ATC S01BC10"
     ],
     [
      "Nitrofurazon",
      "cid:1839",
      "ATC S02AA02"
     ],
     [
      "Oksazolidin",
      "cid:4641",
      "ATC S01BC02"
     ],
     [
      "Oksibuprokain",
      "cid:4633",
      "ATC S01HA02"
     ],
     [
      "Pranoprofen",
      "cid:4888",
      "ATC S01BC09"
     ],
     [
      "Propamidin",
      "cid:64949",
      "ATC S01AX15"
     ],
     [
      "Proparakain",
      "cid:4935",
      "ATC S01HA04"
     ],
     [
      "Rimeksolon",
      "cid:5311412",
      "ATC S01BA13"
     ],
     [
      "Siklopentolat",
      "cid:2905",
      "ATC S01FA04"
     ],
     [
      "Sisteamin",
      "cid:6058",
      "ATC S01XA21"
     ],
     [
      "Sülfafenazol",
      "cid:5335",
      "ATC S01AB05"
     ],
     [
      "Sülfametizol",
      "cid:5328",
      "ATC S01AB01"
     ],
     [
      "Sülfizoksazol",
      "cid:5344",
      "ATC S01AB02"
     ],
     [
      "(+-)-Tetrahidrozolin",
      "cid:5419",
      "ATC S01GA02"
     ],
     [
      "Travoprost",
      "cid:5282226",
      "ATC S01EE04"
     ],
     [
      "Trifluridin",
      "cid:6256",
      "ATC S01AD02"
     ],
     [
      "Vidarabin",
      "cid:21704",
      "ATC S01AD06"
     ]
    ]
   },
   {
    "title": "V · Çeşitli",
    "items": [
     [
      "Adipiyodon",
      "cid:3739",
      "ATC V08AC04"
     ],
     [
      "Amifostin",
      "cid:2141",
      "ATC V03AF05"
     ],
     [
      "Deferasiroks",
      "cid:214348",
      "ATC V03AC03"
     ],
     [
      "Deferipron",
      "cid:2972",
      "ATC V03AC02"
     ],
     [
      "Deksrazoksan",
      "cid:71384",
      "ATC V03AF02"
     ],
     [
      "Diatrizoik asit",
      "cid:2140",
      "ATC V08AA01"
     ],
     [
      "4-(Dimetilamino)fenol",
      "cid:22174",
      "ATC V03AB27"
     ],
     [
      "6-(18F)fluoro-L-DOPA",
      "cid:56494",
      "ATC V09IX05"
     ],
     [
      "Fentolamin",
      "cid:5775",
      "ATC V03AB36"
     ],
     [
      "Florbetaben (18F)",
      "cid:11501341",
      "ATC V09AX06"
     ],
     [
      "İobitridol",
      "cid:65985",
      "ATC V08AB11"
     ],
     [
      "İoksaglik asit",
      "cid:3742",
      "ATC V08AB03"
     ],
     [
      "İomeprol",
      "cid:3731",
      "ATC V08AB10"
     ],
     [
      "İopamidol",
      "cid:65492",
      "ATC V08AB04"
     ],
     [
      "İopanoik asit",
      "cid:3735",
      "ATC V08AC06"
     ],
     [
      "İotalamik asit",
      "cid:3737",
      "ATC V08AA04"
     ],
     [
      "İoversol",
      "cid:3741",
      "ATC V08AB07"
     ],
     [
      "Metirapon",
      "cid:4174",
      "ATC V04CD01"
     ],
     [
      "Metrizamit",
      "cid:443944",
      "ATC V08AB01"
     ],
     [
      "Nalorfin",
      "cid:5284595",
      "ATC V03AB02"
     ],
     [
      "Pentil nitrit",
      "cid:10026",
      "ATC V03AB22"
     ],
     [
      "Perfluorooktil bromür",
      "cid:9873",
      "ATC V08CX01"
     ],
     [
      "Perfluoropentan",
      "cid:12675",
      "ATC V08DA03"
     ],
     [
      "Tolbutamit",
      "cid:5505",
      "ATC V04CA01"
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
    "title": "Protein kinazlar",
    "items": [
     [
      "Adaptiv-respons sensori kinaz sasa",
      "pdb:43QX",
      "43QX · 2,3 Å"
     ],
     [
      "Adenilat kinaz",
      "pdb:3ADK",
      "3ADK · 2,1 Å"
     ],
     [
      "Aktivated CDC42 kinaz 1",
      "pdb:1U4D",
      "1U4D · 2,1 Å"
     ],
     [
      "ALK tirozin kinaz reseptörü",
      "pdb:3LCS",
      "3LCS · 1,9 Å"
     ],
     [
      "Arginin kinaz",
      "pdb:1RL9",
      "1RL9 · 1,4 Å"
     ],
     [
      "Asetilglutamat kinaz",
      "pdb:1GS5",
      "1GS5 · 1,5 Å"
     ],
     [
      "BRASSINOSTEROID INSENSITIVE 1-asosiated reseptörü kinaz 1",
      "pdb:3UIM",
      "3UIM · 2,2 Å"
     ],
     [
      "Bromodomain-kontaining protein 4",
      "pdb:4O75",
      "4O75 · 1,6 Å"
     ],
     [
      "CGMP-Dependent protein kinaz",
      "pdb:4OFF",
      "4OFF · 1,9 Å"
     ],
     [
      "Deoksinukleozit kinaz",
      "pdb:2VP0",
      "2VP0 · 2,2 Å"
     ],
     [
      "Deoksisitidin kinaz",
      "pdb:1P60",
      "1P60 · 2,0 Å"
     ],
     [
      "Diasilgliserol kinaz",
      "pdb:4D2E",
      "4D2E · 2,3 Å"
     ],
     [
      "Diasilgliserol kinaz dgkb",
      "pdb:2QV7",
      "2QV7 · 2,3 Å"
     ],
     [
      "Diasilgliserol kinaz-δ 7",
      "pdb:4UYO",
      "4UYO · 2,2 Å"
     ],
     [
      "Dual spesifisiti mitogen-aktivated protein kinaz kinaz 4",
      "pdb:3ALN",
      "3ALN · 2,3 Å"
     ],
     [
      "Dual spesifisiti mitogen-aktivated protein kinaz kinaz 6",
      "pdb:3FME",
      "3FME · 2,3 Å"
     ],
     [
      "Dual spesifisiti mitogen-aktivated protein kinaz kinaz 7",
      "pdb:2DYL",
      "2DYL · 2,5 Å"
     ],
     [
      "Dual spesifisiti protein kinaz CLK1",
      "pdb:1Z57",
      "1Z57 · 1,7 Å"
     ],
     [
      "Efrin tip-b reseptörü 4",
      "pdb:2YN8",
      "2YN8 · 2,1 Å"
     ],
     [
      "Epitelial diskoidin alanı-kontaining reseptörü 1",
      "pdb:5BVW",
      "5BVW · 1,9 Å"
     ],
     [
      "Foq histidin kinaz",
      "pdb:1ID0",
      "1ID0 · 1,6 Å"
     ],
     [
      "Fosfogliserat kinaz",
      "pdb:1VJD",
      "1VJD · 1,9 Å"
     ],
     [
      "Fosfoinositid-3-kinaz, klas 2, γ polipeptid",
      "pdb:2WWE",
      "2WWE · 1,3 Å"
     ],
     [
      "Fosforilaz kinaz",
      "pdb:1PHK",
      "1PHK · 2,2 Å"
     ],
     [
      "Gliserat kinaz",
      "pdb:1TO6",
      "1TO6 · 2,5 Å"
     ],
     [
      "γ-Glutamil kinaz related protein",
      "pdb:3LKK",
      "3LKK · 2,0 Å"
     ],
     [
      "Hematopoietik progenitor kinaz",
      "pdb:7R9L",
      "7R9L · 2,3 Å"
     ],
     [
      "Histidin kinaz",
      "pdb:5IS1",
      "5IS1 · 2,0 Å"
     ],
     [
      "İnorganik polifosfat/ATP-NAD kinaz",
      "pdb:1U0T",
      "1U0T · 2,3 Å"
     ],
     [
      "İnositol 1,3,4-trisfosfat 5/6-kinaz 4",
      "pdb:7PUP",
      "7PUP · 1,9 Å"
     ],
     [
      "İnositol pirofosfat kinaz",
      "pdb:3T54",
      "3T54 · 1,9 Å"
     ],
     [
      "İnositol-tetrakisfosfat 1-kinaz",
      "pdb:2ODT",
      "2ODT · 2,0 Å"
     ],
     [
      "İnositol-tetrakisfosfat 1-kinaz 1",
      "pdb:7TN7",
      "7TN7 · 2,3 Å"
     ],
     [
      "İnsan mitogen-aktivated protein kinaz kinaz kinaz 3 izoform 2",
      "pdb:2C60",
      "2C60 · 1,3 Å"
     ],
     [
      "İzoform 2 mitogen-aktivated protein kinaz kinaz kinaz kinaz 1",
      "pdb:7KAC",
      "7KAC · 1,9 Å"
     ],
     [
      "K-jun N-terminal kinaz 3",
      "pdb:2P33",
      "2P33 · 2,4 Å"
     ],
     [
      "Kalsiyum-dependent protein kinaz 2",
      "pdb:4MVF",
      "4MVF · 2,0 Å"
     ],
     [
      "Karbamat kinaz",
      "pdb:1E19",
      "1E19 · 1,5 Å"
     ],
     [
      "Kasein kinaz I-lik",
      "pdb:3SV0",
      "3SV0 · 2,0 Å"
     ],
     [
      "Kasein kinaz II alt birimi α",
      "pdb:3KXG",
      "3KXG · 1,7 Å"
     ],
     [
      "Kasein kinaz II alt birimi α-1",
      "pdb:6XX8",
      "6XX8 · 1,8 Å"
     ],
     [
      "Kasein kinaz i izoform γ-3",
      "pdb:2CHL",
      "2CHL · 1,9 Å"
     ],
     [
      "Kasein kinaz ii, α zinciri",
      "pdb:1J91",
      "1J91 · 2,2 Å"
     ],
     [
      "Kasein kinaz-1",
      "pdb:1CSN",
      "1CSN · 2,0 Å"
     ],
     [
      "Kemotaksis protein kea",
      "pdb:1I5A",
      "1I5A · 1,9 Å"
     ],
     [
      "Kimera protein MLK3-SH3 ve MIP (E.C.2.7.11.25)",
      "pdb:6AQB",
      "6AQB · 1,5 Å"
     ],
     [
      "Konserved hipotetikal protein",
      "pdb:1TQP",
      "1TQP · 2,1 Å"
     ],
     [
      "Kreatin kinaz",
      "pdb:1G0W",
      "1G0W · 2,3 Å"
     ],
     [
      "Lipid kinaz",
      "pdb:2BON",
      "2BON · 1,9 Å"
     ],
     [
      "Makrofag-stimulating protein reseptörü",
      "pdb:3PLS",
      "3PLS · 2,2 Å"
     ],
     [
      "MAP kinaz-aktivated protein kinaz 3",
      "pdb:3FXW",
      "3FXW · 2,0 Å"
     ],
     [
      "MAP kinaz-interakting serin/treonin kinaz 2",
      "pdb:2AC3",
      "2AC3 · 2,1 Å"
     ],
     [
      "MAP kinaz-interakting serin/treonin-protein kinaz 1",
      "pdb:2HW6",
      "2HW6 · 2,5 Å"
     ],
     [
      "Maternal embrionik lösin ziper kinaz",
      "pdb:6GVX",
      "6GVX · 2,2 Å"
     ],
     [
      "[3-Metil-2-oksobutanoat dehidrogenaz [lipoamit]] kinaz",
      "pdb:1GKZ",
      "1GKZ · 2,2 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz",
      "pdb:5Z33",
      "5Z33 · 2,0 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz 10",
      "pdb:4KKG",
      "4KKG · 2,4 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz 6",
      "pdb:7AQB",
      "7AQB · 2,3 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz 1",
      "pdb:6WHB",
      "6WHB · 1,9 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz 11",
      "pdb:5K28",
      "5K28 · 1,5 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz 12",
      "pdb:5CEN",
      "5CEN · 1,7 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz 14",
      "pdb:4IDT",
      "4IDT · 2,4 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz 15",
      "pdb:6V0M",
      "6V0M · 1,8 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz 2",
      "pdb:9P6A",
      "9P6A · 2,4 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz 5",
      "pdb:2CLQ",
      "2CLQ · 2,3 Å"
     ],
     [
      "Mitogen-aktivated protein kinaz kinaz kinaz kinaz 1",
      "pdb:6CQD",
      "6CQD · 2,1 Å"
     ],
     [
      "NF-Kapa-β-indusing kinaz",
      "pdb:4G3G",
      "4G3G · 2,5 Å"
     ],
     [
      "Olası asetilglutamat kinaz",
      "pdb:3U6U",
      "3U6U · 1,9 Å"
     ],
     [
      "Olası gliserat kinaz 2",
      "pdb:3CWC",
      "3CWC · 2,2 Å"
     ],
     [
      "Piruvat kinaz",
      "pdb:2E28",
      "2E28 · 2,4 Å"
     ],
     [
      "Protein KINASE CK2, α alt birimi",
      "pdb:1ZOG",
      "1ZOG · 2,3 Å"
     ],
     [
      "Protein kinaz CK2",
      "pdb:1LP4",
      "1LP4 · 1,9 Å"
     ],
     [
      "Reseptörü-interakting serin/treonin-protein kinaz 4",
      "pdb:5WNL",
      "5WNL · 2,5 Å"
     ],
     [
      "Reseptörü-lik protein kinaz ANXUR2",
      "pdb:6A5C",
      "6A5C · 1,7 Å"
     ],
     [
      "Ribosomal protein S6 kinaz α-3",
      "pdb:3G51",
      "3G51 · 1,8 Å"
     ],
     [
      "Rio2 serin kinaz",
      "pdb:1ZAO",
      "1ZAO · 1,8 Å"
     ],
     [
      "RTKC8 kinaz alanı",
      "pdb:8E4T",
      "8E4T · 1,9 Å"
     ],
     [
      "Sel division kontrol protein 2 homolog",
      "pdb:1V0P",
      "1V0P · 2,0 Å"
     ],
     [
      "Sensor histidin kinaz",
      "pdb:2C2A",
      "2C2A · 1,9 Å"
     ],
     [
      "Sensor histidin kinaz iikg",
      "pdb:3SL2",
      "3SL2 · 1,6 Å"
     ],
     [
      "Sensor histidin kinaz ris",
      "pdb:3TE8",
      "3TE8 · 1,7 Å"
     ],
     [
      "Sensor kinaz (iokf protein)",
      "pdb:3EHG",
      "3EHG · 1,7 Å"
     ],
     [
      "Sensor protein",
      "pdb:3I9Y",
      "3I9Y · 2,2 Å"
     ],
     [
      "Sensor protein kinaz valk",
      "pdb:7DUD",
      "7DUD · 1,9 Å"
     ],
     [
      "Sensor-tip histidin kinaz prb",
      "pdb:1YS3",
      "1YS3 · 1,9 Å"
     ],
     [
      "Serin/treonin-protein kinaz 10",
      "pdb:5AJQ",
      "5AJQ · 2,2 Å"
     ],
     [
      "Serin/treonin-protein kinaz N1",
      "pdb:4OTI",
      "4OTI · 1,9 Å"
     ],
     [
      "Serin/treonin-protein kinaz roko4",
      "pdb:4F0F",
      "4F0F · 1,8 Å"
     ],
     [
      "Serin/treonin-protein kinaz vrk3 molekul: vaksinia related kinaz 3",
      "pdb:2JII",
      "2JII · 2,0 Å"
     ],
     [
      "Signal transduktion histidin-protein kinaz/fosfataz mprb",
      "pdb:6BLK",
      "6BLK · 1,6 Å"
     ],
     [
      "Siklin-dependent kinaz-lik 2",
      "pdb:4AAA",
      "4AAA · 1,5 Å"
     ],
     [
      "Sitoplasmik tirozin-protein kinaz BMX",
      "pdb:3SXR",
      "3SXR · 2,4 Å"
     ],
     [
      "Skripk kinaz protein",
      "pdb:8HO6",
      "8HO6 · 2,1 Å"
     ],
     [
      "St20-lik serin/treonin-protein kinaz",
      "pdb:2JFL",
      "2JFL · 2,2 Å"
     ],
     [
      "Sugar kinaz mj0406",
      "pdb:2C4E",
      "2C4E · 1,7 Å"
     ],
     [
      "Tirozin-protein kinaz ITK/TSK",
      "pdb:1SM2",
      "1SM2 · 2,3 Å"
     ],
     [
      "Tirozin-protein kinaz transmembran reseptörü ROR2",
      "pdb:4GT4",
      "4GT4 · 2,4 Å"
     ],
     [
      "Uridilat kinaz",
      "pdb:2JI5",
      "2JI5 · 2,5 Å"
     ],
     [
      "Virulens sensor histidin kinaz foq",
      "pdb:3CGZ",
      "3CGZ · 1,9 Å"
     ]
    ]
   },
   {
    "title": "Proteazlar",
    "items": [
     [
      "Akromobakter proteaz i",
      "pdb:1ARB",
      "1ARB · 1,2 Å"
     ],
     [
      "6-Amino-2-metil-1,7-dihidro-8h-imidazo[4,5-g]kinazolin-8-on",
      "pdb:4QO2",
      "4QO2 · 2,1 Å"
     ],
     [
      "ATP-Dependent proteaz la",
      "pdb:1QZM",
      "1QZM · 1,9 Å"
     ],
     [
      "Az-pro-ala-pro-f-aldehit",
      "pdb:3SGA",
      "3SGA · 1,8 Å"
     ],
     [
      "F stomatin f1511",
      "pdb:3VIV",
      "3VIV · 2,3 Å"
     ],
     [
      "Fotosistem ii d1 proteaz",
      "pdb:1FC9",
      "1FC9 · 1,9 Å"
     ],
     [
      "Fungal proteaz inhibitörü-1",
      "pdb:3BT4",
      "3BT4 · 2,1 Å"
     ],
     [
      "Heksapeptid fosfonat inhibitörü",
      "pdb:2PBK",
      "2PBK · 1,7 Å"
     ],
     [
      "Herpes simpleks virus tip ii proteaz",
      "pdb:1AT3",
      "1AT3 · 2,5 Å"
     ],
     [
      "İnsan sitomegalovirus proteaz",
      "pdb:1CMV",
      "1CMV · 2,3 Å"
     ],
     [
      "Kapsid protein p40: asemblin proteaz",
      "pdb:1IEC",
      "1IEC · 2,2 Å"
     ],
     [
      "Kazal-tip serin proteaz inhibitörü SPI-1",
      "pdb:3PIS",
      "3PIS · 2,0 Å"
     ],
     [
      "α-Litik proteaz",
      "pdb:3PRO",
      "3PRO · 1,8 Å"
     ],
     [
      "Lon proteaz",
      "pdb:6IHG",
      "6IHG · 2,4 Å"
     ],
     [
      "Lupi",
      "pdb:6IY4",
      "6IY4 · 1,6 Å"
     ],
     [
      "Metoksisuksinil-ala-ala-pro-alanin boronik asit inhibitörü",
      "pdb:1GBB",
      "1GBB · 2,1 Å"
     ],
     [
      "Metoksisuksinil-ala-ala-pro-fenilalanin boronik asit inhibitörü",
      "pdb:1GBI",
      "1GBI · 2,3 Å"
     ],
     [
      "Metoksisuksinil-ala-ala-pro-lösin boronik asit inhibitörü",
      "pdb:1GBC",
      "1GBC · 2,2 Å"
     ],
     [
      "Metoksisuksinil-ala-ala-pro-norlösin boronik asit inhibitörü",
      "pdb:3LPR",
      "3LPR · 2,1 Å"
     ],
     [
      "Metoksisuksinil-ala-ala-pro-valin boronik asit inhibitörü",
      "pdb:2LPR",
      "2LPR · 2,3 Å"
     ],
     [
      "1510-N membran proteaz",
      "pdb:3BPP",
      "3BPP · 2,3 Å"
     ],
     [
      "Ovomukoid tird alanı",
      "pdb:1OVO",
      "1OVO · 1,9 Å"
     ],
     [
      "Plasma serin proteaz inhibitörü",
      "pdb:2OL2",
      "2OL2 · 2,0 Å"
     ],
     [
      "M-proteaz",
      "pdb:1MPT",
      "1MPT · 2,4 Å"
     ],
     [
      "Proteaz",
      "pdb:4NJV",
      "4NJV · 1,8 Å"
     ],
     [
      "Protein (kimotripsin/elastaz izoinhibitor 1)",
      "pdb:1EAI",
      "1EAI · 2,4 Å"
     ],
     [
      "Protein (proteaz)",
      "pdb:1C6Y",
      "1C6Y · 2,5 Å"
     ],
     [
      "Protein (α-litik proteaz)",
      "pdb:1BOQ",
      "1BOQ · 2,1 Å"
     ],
     [
      "Romboid proteaz glpg",
      "pdb:3TXT",
      "3TXT · 2,3 Å"
     ],
     [
      "Serin proteaz inhibitörü infestin",
      "pdb:2ERW",
      "2ERW · 1,4 Å"
     ],
     [
      "Sistein proteaz-lik vira",
      "pdb:3EB8",
      "3EB8 · 2,4 Å"
     ],
     [
      "Sitomegalovirus proteaz",
      "pdb:1LAY",
      "1LAY · 2,5 Å"
     ],
     [
      "C-Terminus plasma serin proteaz inhibitörü",
      "pdb:3DY0",
      "3DY0 · 1,6 Å"
     ]
    ]
   },
   {
    "title": "Antikorlar ve Fab parçaları",
    "items": [
     [
      "Ağır zinciri antibodi fab parçası",
      "pdb:3LS5",
      "3LS5 · 1,9 Å"
     ],
     [
      "Ağır zinciri fab parçası 10B9 antibodi",
      "pdb:4POZ",
      "4POZ · 1,8 Å"
     ],
     [
      "Ağır zinciri fab parçası anti-risin monoklonal antibodi RAC18",
      "pdb:4H20",
      "4H20 · 1,9 Å"
     ],
     [
      "Anti egfr antibodi fab, ağır zinciri",
      "pdb:2Z4Q",
      "2Z4Q · 2,3 Å"
     ],
     [
      "Anti-(6-4) fotoprodukt antibodi 64M-5 fab (ağır zinciri)",
      "pdb:6IDH",
      "6IDH · 2,5 Å"
     ],
     [
      "Anti-afamin antibodi N14, fab parçası, hafif zinciri",
      "pdb:5L88",
      "5L88 · 1,9 Å"
     ],
     [
      "Anti-insan epiregulin antibodi 9E5 fab hafif zinciri",
      "pdb:5AZ2",
      "5AZ2 · 1,6 Å"
     ],
     [
      "Antibodi fab parçası (ağır zinciri)",
      "pdb:1F8T",
      "1F8T · 2,2 Å"
     ],
     [
      "Antibodi fab parçası L-zinciri",
      "pdb:6LKT",
      "6LKT · 1,8 Å"
     ],
     [
      "Dna (5'-d(*(64t)p*(5pi))-3')",
      "pdb:6IDG",
      "6IDG · 2,0 Å"
     ],
     [
      "Dna (5'-d(*kp*kp*kp*gp*tp*kp*kp*ap*tp*ap*ap*tp*kp*ap*kp*tp*kp*g)-3')",
      "pdb:3VW3",
      "3VW3 · 2,5 Å"
     ],
     [
      "Dodekapeptid: KLASIPTHTSPL",
      "pdb:2A6I",
      "2A6I · 2,5 Å"
     ],
     [
      "Fab antibodi ağır zinciri",
      "pdb:1CR9",
      "1CR9 · 2,0 Å"
     ],
     [
      "Fab antibodi, hafif zinciri",
      "pdb:4AEH",
      "4AEH · 1,6 Å"
     ],
     [
      "Fab M82G2, ağır zinciri",
      "pdb:1RFD",
      "1RFD · 2,1 Å"
     ],
     [
      "Fab parçası anti-CD20 antibodi ofatumumab, ağır zinciri",
      "pdb:3GIZ",
      "3GIZ · 2,2 Å"
     ],
     [
      "Fab parçası insan anti-HIV antibodi N12-i2, hafif zinciri",
      "pdb:3QEG",
      "3QEG · 1,9 Å"
     ],
     [
      "Hafif zinciri anti HIV fab insan 21k antibodi",
      "pdb:3LMJ",
      "3LMJ · 2,2 Å"
     ],
     [
      "Hafif zinciri fab parçası fviia antibodi mab4F5",
      "pdb:5YUP",
      "5YUP · 1,8 Å"
     ],
     [
      "İg1-lambda s155-4 fab (ağır zinciri)",
      "pdb:1MFE",
      "1MFE · 2,0 Å"
     ],
     [
      "İg1-lambda s155-4 fab (hafif zinciri)",
      "pdb:1MFB",
      "1MFB · 2,1 Å"
     ],
     [
      "İg2b-kapa jel103 fab (ağır zinciri)",
      "pdb:1MRD",
      "1MRD · 2,3 Å"
     ],
     [
      "İmunoglobulin fab 5g9",
      "pdb:1FGN",
      "1FGN · 2,5 Å"
     ],
     [
      "İmunoglobulin fab D3, hafif zinciri",
      "pdb:1K6Q",
      "1K6Q · 2,4 Å"
     ],
     [
      "JAA-F11 fab antibodi parçası, ağır zinciri",
      "pdb:3GNM",
      "3GNM · 2,1 Å"
     ],
     [
      "Monoklonal antibodi 10B12 fab hafif zinciri",
      "pdb:6BPD",
      "6BPD · 2,3 Å"
     ],
     [
      "Monoklonal antibodi 4F7 fab hafif zinciri",
      "pdb:6BPB",
      "6BPB · 1,9 Å"
     ],
     [
      "Monoklonal antibodi 9F8 fab parçası H zinciri",
      "pdb:3VG0",
      "3VG0 · 2,3 Å"
     ],
     [
      "Monoklonal antibodi fab parçası mn423 l zinciri",
      "pdb:3L1O",
      "3L1O · 2,0 Å"
     ],
     [
      "Mus antibodi fab parçası, ig1-kapa hafif zinciri",
      "pdb:5L7X",
      "5L7X · 1,9 Å"
     ],
     [
      "S25-2 Fab (ig1k) ağır zinciri",
      "pdb:1Q9K",
      "1Q9K · 2,0 Å"
     ],
     [
      "Sonepsizumab antibodi fab parçası, hafif zinciri",
      "pdb:3I9G",
      "3I9G · 1,9 Å"
     ],
     [
      "Tp7 fab",
      "pdb:1AY1",
      "1AY1 · 2,2 Å"
     ]
    ]
   },
   {
    "title": "İyon kanalları ve taşıyıcılar",
    "items": [
     [
      "Endosomal/lisosomal potasyum kanel TMEM175",
      "pdb:7UNL",
      "7UNL · 2,5 Å"
     ],
     [
      "G protein-aktivated invard rektifier potasyum kanel 2",
      "pdb:2E4F",
      "2E4F · 2,3 Å"
     ],
     [
      "Glua2 S1S2 alanı",
      "pdb:3LSW",
      "3LSW · 1,8 Å"
     ],
     [
      "Glua3 S1S2 alanı",
      "pdb:3LSX",
      "3LSX · 2,0 Å"
     ],
     [
      "Glutamat [NMDA] reseptörü alt birimi ε-4",
      "pdb:3OEL",
      "3OEL · 1,9 Å"
     ],
     [
      "Glutamat reseptörü 3",
      "pdb:4F22",
      "4F22 · 2,1 Å"
     ],
     [
      "Glutamat reseptörü IIB,glutamat reseptörü IIB",
      "pdb:4WXJ",
      "4WXJ · 2,0 Å"
     ],
     [
      "Glutamat reseptörü ionotropik, NMDA 2D",
      "pdb:4JWY",
      "4JWY · 2,0 Å"
     ],
     [
      "Glutamat reseptörü, ionotropik kainat 1",
      "pdb:2ZNS",
      "2ZNS · 2,0 Å"
     ],
     [
      "Glutamat reseptörü, ionotropik kainat 3",
      "pdb:3U92",
      "3U92 · 1,9 Å"
     ],
     [
      "İntermediat konduktans kalsiyum-aktivated potasyum kanel protein 4",
      "pdb:6D42",
      "6D42 · 1,8 Å"
     ],
     [
      "Kalsiyum-aktivated potasyum kanel alt birimi α-1",
      "pdb:6V5A",
      "6V5A · 2,0 Å"
     ],
     [
      "Kir3.1-prokariotik kir kanel kimera",
      "pdb:2QKS",
      "2QKS · 2,2 Å"
     ],
     [
      "Klorür kanel protein klk-ka",
      "pdb:2PFI",
      "2PFI · 1,6 Å"
     ],
     [
      "Kv1.2 voltag-gated potasyum kanel",
      "pdb:1QDV",
      "1QDV · 1,6 Å"
     ],
     [
      "Mukolipin-1",
      "pdb:5TJA",
      "5TJA · 2,3 Å"
     ],
     [
      "NMDA glutamat reseptörü alt birimi",
      "pdb:3QEK",
      "3QEK · 2,0 Å"
     ],
     [
      "Potasyum kanel kv4.2",
      "pdb:1NN7",
      "1NN7 · 2,1 Å"
     ],
     [
      "Potasyum kanel subfamili K member 9",
      "pdb:9G9W",
      "9G9W · 2,5 Å"
     ],
     [
      "Potasyum voltag-gated kanel subfamili a member 3",
      "pdb:4BGC",
      "4BGC · 1,2 Å"
     ],
     [
      "Potasyum voltag-gated kanel subfamili D member 2",
      "pdb:1S6C",
      "1S6C · 2,0 Å"
     ],
     [
      "Potasyum voltag-gated kanel subfamili H member 2",
      "pdb:6SYG",
      "6SYG · 1,5 Å"
     ],
     [
      "Potasyum voltag-gated kanel subfamili KQT member 1",
      "pdb:3BJ4",
      "3BJ4 · 2,0 Å"
     ],
     [
      "Rianodin reseptörü 1",
      "pdb:9ZKD",
      "9ZKD · 2,3 Å"
     ],
     [
      "Rianodin reseptörü 3",
      "pdb:4ERV",
      "4ERV · 1,8 Å"
     ],
     [
      "Smal konduktans kalsiyum-aktivated potasyum kanel protein 2",
      "pdb:2PNV",
      "2PNV · 2,1 Å"
     ],
     [
      "Transient reseptörü potential kation kanel subfamili V member 3",
      "pdb:4N5Q",
      "4N5Q · 1,9 Å"
     ],
     [
      "(Unk)(unk)(unk)(unk)",
      "pdb:3RQR",
      "3RQR · 2,2 Å"
     ],
     [
      "Voltag-dependent L-tip kalsiyum kanel alt birimi α-1C",
      "pdb:5V2P",
      "5V2P · 2,0 Å"
     ],
     [
      "Voltag-dependent L-tip kalsiyum kanel alt birimi β-2",
      "pdb:4DEY",
      "4DEY · 1,9 Å"
     ],
     [
      "Voltag-dependent L-tip kalsiyum kanel α-1C alt birimi",
      "pdb:1T0J",
      "1T0J · 2,0 Å"
     ],
     [
      "Voltag-dependent L-tip kalsiyum kanel α-1S alt birimi",
      "pdb:1T3L",
      "1T3L · 2,2 Å"
     ],
     [
      "Voltag-gated kalsiyum kanel alt birimi β2a",
      "pdb:1T0H",
      "1T0H · 2,0 Å"
     ]
    ]
   },
   {
    "title": "G proteinine bağlı reseptörler",
    "items": [
     [
      "Adhesion G-protein kupled reseptörü G4",
      "pdb:8B55",
      "8B55 · 1,4 Å"
     ],
     [
      "β-1 Adrenergik reseptörü",
      "pdb:2Y00",
      "2Y00 · 2,5 Å"
     ],
     [
      "γ-Aminobutirik asit tip B reseptörü alt birimi 2",
      "pdb:4F11",
      "4F11 · 2,4 Å"
     ],
     [
      "Apelin reseptörü",
      "pdb:9LQY",
      "9LQY · 2,4 Å"
     ],
     [
      "Azurin-1",
      "pdb:6L1V",
      "6L1V · 2,3 Å"
     ],
     [
      "D(4) dopamin reseptörü, solubl sitokrom b562 kimera",
      "pdb:5WIV",
      "5WIV · 2,1 Å"
     ],
     [
      "Fukoz-bağlayıcı lektin protein",
      "pdb:6STZ",
      "6STZ · 1,1 Å"
     ],
     [
      "G protein-kupled reseptörü kinaz 5",
      "pdb:8UAP",
      "8UAP · 2,5 Å"
     ],
     [
      "HTH-Tip transkriptional regulator drok",
      "pdb:6RO6",
      "6RO6 · 1,4 Å"
     ],
     [
      "İner membran protein",
      "pdb:6QVP",
      "6QVP · 1,9 Å"
     ],
     [
      "Kalsitonin",
      "pdb:5II0",
      "5II0 · 2,1 Å"
     ],
     [
      "Kumopsin1",
      "pdb:6I9K",
      "6I9K · 2,1 Å"
     ],
     [
      "Lipoprotein, olası",
      "pdb:5T0Z",
      "5T0Z · 2,3 Å"
     ],
     [
      "Met-ala-ser",
      "pdb:6JF6",
      "6JF6 · 2,4 Å"
     ],
     [
      "Mu-tip opioid reseptörü",
      "pdb:5C1M",
      "5C1M · 2,1 Å"
     ],
     [
      "Nanobodi 39",
      "pdb:8E0G",
      "8E0G · 2,1 Å"
     ],
     [
      "4-Oksalokrotonat tautomeraz",
      "pdb:6OGM",
      "6OGM · 1,9 Å"
     ],
     [
      "Oreksin reseptörü tip 1",
      "pdb:6TP6",
      "6TP6 · 2,3 Å"
     ],
     [
      "Oreksin reseptörü tip 2,glga glikogen sintaz,oreksin reseptörü tip 2",
      "pdb:5WQC",
      "5WQC · 2,0 Å"
     ],
     [
      "P2Y purinoseptor 1, rubredoksin, P2Y purinoseptor 1",
      "pdb:4XNV",
      "4XNV · 2,2 Å"
     ],
     [
      "Peptid paratiroid hormon-related protein",
      "pdb:7UZO",
      "7UZO · 1,3 Å"
     ],
     [
      "Pertusis lik toksin alt birimi B",
      "pdb:6TYN",
      "6TYN · 2,3 Å"
     ],
     [
      "Pertusis-lik toksin alt birimi",
      "pdb:6TYO",
      "6TYO · 2,0 Å"
     ],
     [
      "Proteaz-sensitiv uter kapsid protein",
      "pdb:6OAI",
      "6OAI · 1,9 Å"
     ],
     [
      "G-Protein kupled reseptörü 4",
      "pdb:9JVM",
      "9JVM · 2,4 Å"
     ],
     [
      "Ptrp[1-36]",
      "pdb:8D51",
      "8D51 · 2,0 Å"
     ],
     [
      "Ptrp[1-36] 24,28,31 XCP",
      "pdb:7UZP",
      "7UZP · 2,3 Å"
     ],
     [
      "Reseptörü aktiviti-modifiing protein 1",
      "pdb:3N7S",
      "3N7S · 2,1 Å"
     ],
     [
      "Rodopsin",
      "pdb:1U19",
      "1U19 · 2,2 Å"
     ],
     [
      "Sfingozin 1-fosfat reseptörü 5,solubl sitokrom b562",
      "pdb:7YXA",
      "7YXA · 2,2 Å"
     ],
     [
      "Solubl sitokrom b562, δ-tip opioid reseptörü kimerik protein",
      "pdb:4N6H",
      "4N6H · 1,8 Å"
     ],
     [
      "Tanımlanmamış protein",
      "pdb:5T10",
      "5T10 · 2,5 Å"
     ],
     [
      "Vasoaktiv intestinal polipeptid reseptörü 2",
      "pdb:2X57",
      "2X57 · 2,1 Å"
     ]
    ]
   },
   {
    "title": "Nükleer reseptörler",
    "items": [
     [
      "Androgen reseptörü",
      "pdb:1T7T",
      "1T7T · 1,7 Å"
     ],
     [
      "Estrogen reseptörü",
      "pdb:9N0A",
      "9N0A · 2,5 Å"
     ],
     [
      "Estrogen reseptörü β",
      "pdb:2Z4B",
      "2Z4B · 2,3 Å"
     ],
     [
      "Estrogen-related reseptörü γ",
      "pdb:2E2R",
      "2E2R · 1,6 Å"
     ],
     [
      "Fksksf motif peptid",
      "pdb:1T73",
      "1T73 · 2,2 Å"
     ],
     [
      "Fkskslf motif peptid",
      "pdb:1T7R",
      "1T7R · 1,4 Å"
     ],
     [
      "Fkskslv motif peptid",
      "pdb:1T79",
      "1T79 · 1,8 Å"
     ],
     [
      "Glukokortikoid reseptörü",
      "pdb:5UC1",
      "5UC1 · 2,4 Å"
     ],
     [
      "Lksksl motif peptid",
      "pdb:1T7F",
      "1T7F · 1,6 Å"
     ],
     [
      "Mineralokortikoid reseptörü",
      "pdb:1YA3",
      "1YA3 · 2,3 Å"
     ],
     [
      "Nuklear hormon reseptörü 7",
      "pdb:7Q71",
      "7Q71 · 2,0 Å"
     ],
     [
      "Nuklear hormon reseptörü HR38",
      "pdb:1PDU",
      "1PDU · 2,3 Å"
     ],
     [
      "Nuklear reseptörü koaktivator 1",
      "pdb:1XIU",
      "1XIU · 2,5 Å"
     ],
     [
      "Nuklear reseptörü ROR-γ",
      "pdb:5X8S",
      "5X8S · 2,2 Å"
     ],
     [
      "Nuklear reseptörü subfamili 4 grup A member 1",
      "pdb:3V3E",
      "3V3E · 2,1 Å"
     ],
     [
      "Nuklear reseptörü subfamili 4 grup A member 2",
      "pdb:5Y41",
      "5Y41 · 2,0 Å"
     ],
     [
      "Progesteron reseptörü",
      "pdb:1SR7",
      "1SR7 · 1,5 Å"
     ],
     [
      "Retinoik asit reseptörü rksr-α",
      "pdb:1FBY",
      "1FBY · 2,3 Å"
     ],
     [
      "Retinoik asit reseptörü RXR-γ",
      "pdb:2GL8",
      "2GL8 · 2,4 Å"
     ],
     [
      "Retinoik asit reseptörü β",
      "pdb:1XAP",
      "1XAP · 2,1 Å"
     ],
     [
      "Retinoik asit reseptörü γ",
      "pdb:3LBD",
      "3LBD · 2,4 Å"
     ],
     [
      "Retinoik asit reseptörü γ-1",
      "pdb:1FCY",
      "1FCY · 1,3 Å"
     ],
     [
      "Retinoik asit reseptörü γ-2",
      "pdb:1EXA",
      "1EXA · 1,6 Å"
     ],
     [
      "SHP NR boks 1 peptid",
      "pdb:5UFS",
      "5UFS · 2,1 Å"
     ],
     [
      "Steroid hormon reseptörü ERR1",
      "pdb:2PJL",
      "2PJL · 2,3 Å"
     ],
     [
      "Steroid reseptörü koaktivator-1",
      "pdb:1U9E",
      "1U9E · 2,4 Å"
     ],
     [
      "Tiroid hormon reseptörü β",
      "pdb:3D57",
      "3D57 · 2,2 Å"
     ],
     [
      "Tiroid hormon reseptörü β-1",
      "pdb:1N46",
      "1N46 · 2,2 Å"
     ],
     [
      "Ultraspirakl",
      "pdb:2R40",
      "2R40 · 2,4 Å"
     ],
     [
      "Ultraspirakl protein",
      "pdb:1G2N",
      "1G2N · 1,6 Å"
     ],
     [
      "Vitamin d3 reseptörü",
      "pdb:1IE9",
      "1IE9 · 1,4 Å"
     ],
     [
      "Vkskslf motif peptid",
      "pdb:1T74",
      "1T74 · 2,0 Å"
     ],
     [
      "Vksksv motif peptid",
      "pdb:1T76",
      "1T76 · 2,1 Å"
     ]
    ]
   },
   {
    "title": "DNA/RNA polimerazlar",
    "items": [
     [
      "5'-D(*dap*dtp*dgp*dkp*dgp*dap*dgp*dtp*dkp*dap*dgp*dgp*da)-3'",
      "pdb:3EYZ",
      "3EYZ · 2,1 Å"
     ],
     [
      "5'-D(*tp*gp*tp*ap*kp*ap*ap*tp*gp*gp*g)-3'",
      "pdb:3UGO",
      "3UGO · 2,1 Å"
     ],
     [
      "Dna (5'-d(*ap*ap*ap*tp*gp*gp*kp*gp*kp*kp*gp*tp*gp*gp*tp*k)-3')",
      "pdb:4DF4",
      "4DF4 · 2,2 Å"
     ],
     [
      "Dna (5'-d(p*ap*tp*ap*kp*tp*g)-3')",
      "pdb:4P4M",
      "4P4M · 1,9 Å"
     ],
     [
      "Dna (5'-d(p*gp*kp*kp*g)-3')",
      "pdb:5TWP",
      "5TWP · 2,0 Å"
     ],
     [
      "DNA polimeraz",
      "pdb:7B06",
      "7B06 · 2,3 Å"
     ],
     [
      "DNA polimeraz I, termostabl",
      "pdb:4XIU",
      "4XIU · 2,5 Å"
     ],
     [
      "DNA polimeraz III, β alt birimi",
      "pdb:1VPK",
      "1VPK · 2,0 Å"
     ],
     [
      "Dna polimeraz i",
      "pdb:1KTQ",
      "1KTQ · 2,5 Å"
     ],
     [
      "Dna polimeraz iii psi alt birimi",
      "pdb:1EM8",
      "1EM8 · 2,1 Å"
     ],
     [
      "DNA polimeraz katalitik alt birimi",
      "pdb:8OJC",
      "8OJC · 2,1 Å"
     ],
     [
      "DNA polimeraz lambda",
      "pdb:2PFP",
      "2PFP · 2,1 Å"
     ],
     [
      "DNA-Direkted DNA/RNA polimeraz mu",
      "pdb:5ZLC",
      "5ZLC · 2,0 Å"
     ],
     [
      "Dna-direkted rna polimerases i, ii, ve iii alt birimi rpabk 1",
      "pdb:1DZF",
      "1DZF · 1,9 Å"
     ],
     [
      "DNA-Direkted RNA polimeraz alt birimi L",
      "pdb:2PA8",
      "2PA8 · 1,8 Å"
     ],
     [
      "DNA-Direkted RNA polimeraz alt birimi β",
      "pdb:3E7H",
      "3E7H · 1,7 Å"
     ],
     [
      "DNA-Direkted RNA polimeraz II alt birimi RPB1",
      "pdb:4JXT",
      "4JXT · 1,9 Å"
     ],
     [
      "DNA-Direkted RNA polimeraz II largest alt birimi",
      "pdb:2GHQ",
      "2GHQ · 2,0 Å"
     ],
     [
      "DNA-Direkted RNA polimeraz III alt birimi rpk8",
      "pdb:3AYH",
      "3AYH · 2,2 Å"
     ],
     [
      "DNA-Direkted RNA polimeraz, alt birimi F",
      "pdb:4QJF",
      "4QJF · 2,3 Å"
     ],
     [
      "Dovnstream primer strand",
      "pdb:4LZG",
      "4LZG · 1,6 Å"
     ],
     [
      "Kard",
      "pdb:4XAX",
      "4XAX · 2,4 Å"
     ],
     [
      "Ktd-peptid",
      "pdb:3D9O",
      "3D9O · 2,0 Å"
     ],
     [
      "Neq528",
      "pdb:5OXZ",
      "5OXZ · 1,2 Å"
     ],
     [
      "Olası tanımlanmamış protein",
      "pdb:3WOE",
      "3WOE · 2,4 Å"
     ],
     [
      "Protein (dna polimeraz i)",
      "pdb:5KTQ",
      "5KTQ · 2,5 Å"
     ],
     [
      "Protein (dna polimeraz)",
      "pdb:1QHT",
      "1QHT · 2,1 Å"
     ],
     [
      "Protein (larg parçası dna polimeraz i)",
      "pdb:4KTQ",
      "4KTQ · 2,5 Å"
     ],
     [
      "Rna polimeraz sigma faktörü",
      "pdb:1H3L",
      "1H3L · 2,4 Å"
     ],
     [
      "Sel sikl regulatori protein gkra",
      "pdb:5YIX",
      "5YIX · 2,3 Å"
     ],
     [
      "Ser-pro-tr-ser-pro-ser-tir-ser-pro-tpo-ser-pro-ser-tir-ser",
      "pdb:9B9L",
      "9B9L · 2,5 Å"
     ],
     [
      "Sigma faktörü siga",
      "pdb:1KU3",
      "1KU3 · 1,8 Å"
     ],
     [
      "Terminal deoksinukleotidiltransferaz",
      "pdb:1JMS",
      "1JMS · 2,4 Å"
     ]
    ]
   },
   {
    "title": "Transkripsiyon faktörleri ve DNA",
    "items": [
     [
      "T-Boks transkription faktörü T",
      "pdb:8FMU",
      "8FMU · 2,0 Å"
     ],
     [
      "Dna (25-mer)",
      "pdb:6Y36",
      "6Y36 · 2,3 Å"
     ],
     [
      "Dna (5'-d(*ap*ap*gp*tp*tp*gp*gp*kp*ap*tp*gp*kp*kp*ap*ap*kp*tp*t)-3')",
      "pdb:9XVQ",
      "9XVQ · 1,8 Å"
     ],
     [
      "Dna (5'-d(*gp*ap*kp*tp*tp*gp*kp*kp*ap*ap*kp*t)-3')",
      "pdb:9JH2",
      "9JH2 · 2,3 Å"
     ],
     [
      "Dna (5'-d(*gp*ap*tp*gp*gp*kp*ap*tp*kp*tp*tp*gp*kp*kp*ap*ap*kp*t)-3')",
      "pdb:9WA7",
      "9WA7 · 2,3 Å"
     ],
     [
      "Dna (5'-d(*gp*gp*gp*ap*ap*tp*ap*tp*tp*kp*kp*k)-3')",
      "pdb:7DCI",
      "7DCI · 1,7 Å"
     ],
     [
      "Dna (5'-d(p*tp*kp*tp*tp*ap*tp*ap*ap*ap*tp*ap*gp*tp*t)-3')",
      "pdb:8C84",
      "8C84 · 1,9 Å"
     ],
     [
      "Grainihead-lik protein 1 homolog",
      "pdb:5MPI",
      "5MPI · 2,3 Å"
     ],
     [
      "Grea protein",
      "pdb:1GRJ",
      "1GRJ · 2,2 Å"
     ],
     [
      "Heat şok faktörü protein 2",
      "pdb:5D8K",
      "5D8K · 1,7 Å"
     ],
     [
      "Mads boks transkription enhanser faktörü 2, polipeptid a",
      "pdb:1EGW",
      "1EGW · 1,5 Å"
     ],
     [
      "Nf-ik",
      "pdb:1N1J",
      "1N1J · 1,7 Å"
     ],
     [
      "Non-templat strand",
      "pdb:4ROE",
      "4ROE · 2,2 Å"
     ],
     [
      "Nuklear transkription faktörü Y alt birimi γ",
      "pdb:9R4D",
      "9R4D · 1,7 Å"
     ],
     [
      "Protein (t protein)",
      "pdb:1XBR",
      "1XBR · 2,5 Å"
     ],
     [
      "Protein (tata bağlayıcı protein (tbp))",
      "pdb:1CDW",
      "1CDW · 1,9 Å"
     ],
     [
      "Protein (transkription faktörü iia - toa2 alt birimi)",
      "pdb:1YTF",
      "1YTF · 2,5 Å"
     ],
     [
      "Protein (transkription initiation faktörü iib)",
      "pdb:1AIS",
      "1AIS · 2,1 Å"
     ],
     [
      "Proto-onkogen k-jun",
      "pdb:1JNM",
      "1JNM · 2,2 Å"
     ],
     [
      "Stat-4",
      "pdb:1BGF",
      "1BGF · 1,4 Å"
     ],
     [
      "Transkription faktörü AP-1",
      "pdb:5T01",
      "5T01 · 1,9 Å"
     ],
     [
      "Transkription faktörü COE1",
      "pdb:3MQI",
      "3MQI · 2,3 Å"
     ],
     [
      "Transkription faktörü COE3",
      "pdb:3MUJ",
      "3MUJ · 1,9 Å"
     ],
     [
      "Transkription faktörü etv6",
      "pdb:1LKY",
      "1LKY · 2,3 Å"
     ],
     [
      "Transkription faktörü tau alt birimi sfk1",
      "pdb:4BJI",
      "4BJI · 1,4 Å"
     ],
     [
      "Transkription faktörü tau alt birimi sfk7",
      "pdb:4BJJ",
      "4BJJ · 2,4 Å"
     ],
     [
      "Transkription faktörü TFIIB-lik",
      "pdb:3H4C",
      "3H4C · 2,3 Å"
     ],
     [
      "Transkription initiation faktörü IIA larg zinciri",
      "pdb:1RM1",
      "1RM1 · 2,5 Å"
     ],
     [
      "Transkription initiation faktörü IIA smal zinciri",
      "pdb:1NH2",
      "1NH2 · 1,9 Å"
     ],
     [
      "Transkription initiation faktörü IIA γ zinciri",
      "pdb:1NVP",
      "1NVP · 2,1 Å"
     ],
     [
      "Transkription initiation faktörü IIE alt birimi β",
      "pdb:5GPY",
      "5GPY · 2,1 Å"
     ],
     [
      "Transkription initiation faktörü iib",
      "pdb:1D3U",
      "1D3U · 2,4 Å"
     ],
     [
      "Transkription regulatori protein MOTA",
      "pdb:1KAF",
      "1KAF · 1,6 Å"
     ]
    ]
   },
   {
    "title": "Virüs proteinleri",
    "items": [
     [
      "Afrikan hors siknes virus (serotip 4) vp7",
      "pdb:1AHS",
      "1AHS · 2,3 Å"
     ],
     [
      "E protein",
      "pdb:5MV1",
      "5MV1 · 2,3 Å"
     ],
     [
      "E3 SUMO-protein ligaz ranbp2",
      "pdb:4LQW",
      "4LQW · 1,9 Å"
     ],
     [
      "Envelop glikoprotein",
      "pdb:3P54",
      "3P54 · 2,1 Å"
     ],
     [
      "Envelop protein",
      "pdb:5AAM",
      "5AAM · 2,5 Å"
     ],
     [
      "Envelop protein E",
      "pdb:3WE1",
      "3WE1 · 2,3 Å"
     ],
     [
      "Flavivirin proteaz ns3",
      "pdb:2V8O",
      "2V8O · 1,9 Å"
     ],
     [
      "Fusion protein nonstruktural protein 2B ve nonstruktural protein 3",
      "pdb:3L6P",
      "3L6P · 2,2 Å"
     ],
     [
      "Genom poliprotein",
      "pdb:6S95",
      "6S95 · 1,2 Å"
     ],
     [
      "Helikaz/nukleozit trifosfataz",
      "pdb:2Z83",
      "2Z83 · 1,8 Å"
     ],
     [
      "Hemaglutinin HA2 zinciri",
      "pdb:3EYK",
      "3EYK · 2,5 Å"
     ],
     [
      "Kapsid premembran protein",
      "pdb:6VG5",
      "6VG5 · 1,5 Å"
     ],
     [
      "Kapsid protein",
      "pdb:5OW2",
      "5OW2 · 2,0 Å"
     ],
     [
      "Kapsid protein k",
      "pdb:1EP6",
      "1EP6 · 2,5 Å"
     ],
     [
      "Major envelop protein e",
      "pdb:1OK8",
      "1OK8 · 2,0 Å"
     ],
     [
      "Non-struktural protein 1",
      "pdb:5YXA",
      "5YXA · 2,1 Å"
     ],
     [
      "Nonstruktural protein NS5",
      "pdb:4R8R",
      "4R8R · 1,5 Å"
     ],
     [
      "NS2B-NS3 proteaz",
      "pdb:4M9K",
      "4M9K · 1,5 Å"
     ],
     [
      "Ns3",
      "pdb:4R8T",
      "4R8T · 2,1 Å"
     ],
     [
      "NS3 proteaz",
      "pdb:5H4I",
      "5H4I · 2,0 Å"
     ],
     [
      "Ntaia virus metiltransferaz",
      "pdb:8BXK",
      "8BXK · 2,3 Å"
     ],
     [
      "Nuklear por kompleksi protein nup153",
      "pdb:6AYA",
      "6AYA · 2,4 Å"
     ],
     [
      "ORF22 similar to kskgv ORF19",
      "pdb:4YE7",
      "4YE7 · 1,4 Å"
     ],
     [
      "Poliprotein",
      "pdb:2FOM",
      "2FOM · 1,5 Å"
     ],
     [
      "Rna (5'-r(p*ap*gp*ap*kp*u)-3')",
      "pdb:5MFX",
      "5MFX · 1,6 Å"
     ],
     [
      "RNA helikaz",
      "pdb:7XT0",
      "7XT0 · 2,5 Å"
     ],
     [
      "RNA-Direkted RNA polimeraz NS5",
      "pdb:3EVG",
      "3EVG · 2,2 Å"
     ],
     [
      "Serin proteaz alt birimi ns2b",
      "pdb:2WHX",
      "2WHX · 2,2 Å"
     ],
     [
      "Serin proteaz alt birimi ns3",
      "pdb:2JLR",
      "2JLR · 2,0 Å"
     ],
     [
      "Serin proteaz NS3",
      "pdb:3U1I",
      "3U1I · 2,3 Å"
     ],
     [
      "Sindbis virus kapsid protein",
      "pdb:1KXF",
      "1KXF · 2,4 Å"
     ],
     [
      "Spaser peptid 1",
      "pdb:8V17",
      "8V17 · 1,5 Å"
     ],
     [
      "Viral kapsid vp6",
      "pdb:1QHD",
      "1QHD · 1,9 Å"
     ]
    ]
   },
   {
    "title": "Toksinler",
    "items": [
     [
      "Bukain",
      "pdb:2H8U",
      "2H8U · 2,1 Å"
     ],
     [
      "Bukandin",
      "pdb:1F94",
      "1F94 · 1,0 Å"
     ],
     [
      "Denmotoksin",
      "pdb:2H5F",
      "2H5F · 1,9 Å"
     ],
     [
      "Difteria toksin",
      "pdb:1DDT",
      "1DDT · 2,0 Å"
     ],
     [
      "Difteria toksin (dimerik)",
      "pdb:1SGK",
      "1SGK · 2,3 Å"
     ],
     [
      "α-Elapitoksin-dp2a",
      "pdb:4LFT",
      "4LFT · 1,7 Å"
     ],
     [
      "Erabutoksin k",
      "pdb:6PNW",
      "6PNW · 2,0 Å"
     ],
     [
      "Fasikulin 1",
      "pdb:1FAS",
      "1FAS · 1,8 Å"
     ],
     [
      "Fusion muskarinik toksin 1, muskarinik m1-toksin1",
      "pdb:3FEV",
      "3FEV · 1,3 Å"
     ],
     [
      "β-İnsekt eksitatori toksin bj-kstrit",
      "pdb:4KYP",
      "4KYP · 1,7 Å"
     ],
     [
      "İrditoksin alt birimi B",
      "pdb:2H7Z",
      "2H7Z · 1,5 Å"
     ],
     [
      "Kapa-bungarotoksin",
      "pdb:1KBA",
      "1KBA · 2,3 Å"
     ],
     [
      "γ-Kardiotoksin",
      "pdb:1TGX",
      "1TGX · 1,6 Å"
     ],
     [
      "β-Kardiotoksin OH-27",
      "pdb:3PLC",
      "3PLC · 2,4 Å"
     ],
     [
      "Kardiotoksin v",
      "pdb:1KXI",
      "1KXI · 2,2 Å"
     ],
     [
      "Kardiotoksin vii4",
      "pdb:1CDT",
      "1CDT · 2,5 Å"
     ],
     [
      "Kardiotoksin-3",
      "pdb:1H0J",
      "1H0J · 1,9 Å"
     ],
     [
      "α-Kobratoksin",
      "pdb:2CTX",
      "2CTX · 2,4 Å"
     ],
     [
      "Kp4 toksin",
      "pdb:1KPT",
      "1KPT · 1,8 Å"
     ],
     [
      "α-Lik nörotoksin bmk m1",
      "pdb:1DJT",
      "1DJT · 1,2 Å"
     ],
     [
      "α-Lik toksin bmk-M7",
      "pdb:1KV0",
      "1KV0 · 1,4 Å"
     ],
     [
      "Muskarinik m1-toksin1",
      "pdb:2VLW",
      "2VLW · 1,4 Å"
     ],
     [
      "Muskarinik toksin/asetilkolin reseptörü bağlayıcı protein",
      "pdb:1FF4",
      "1FF4 · 1,5 Å"
     ],
     [
      "α-Nörotoksin",
      "pdb:1IQ9",
      "1IQ9 · 1,8 Å"
     ],
     [
      "Nörotoksin 2",
      "pdb:1JZA",
      "1JZA · 2,2 Å"
     ],
     [
      "Peptid inhibitörü",
      "pdb:1HC9",
      "1HC9 · 1,8 Å"
     ],
     [
      "Protein (toksin)",
      "pdb:1KP6",
      "1KP6 · 1,8 Å"
     ],
     [
      "Sinergistik-tip venom protein S2C4",
      "pdb:7C28",
      "7C28 · 2,4 Å"
     ],
     [
      "Sitotoksin 1",
      "pdb:3VTS",
      "3VTS · 2,4 Å"
     ],
     [
      "Sitotoksin 6",
      "pdb:1UG4",
      "1UG4 · 1,6 Å"
     ],
     [
      "Skorpion nörotoksin (variant 3)",
      "pdb:2SN3",
      "2SN3 · 1,2 Å"
     ],
     [
      "Smk toksin",
      "pdb:1KVE",
      "1KVE · 1,8 Å"
     ],
     [
      "Toksin ii",
      "pdb:1AHO",
      "1AHO · 1,0 Å"
     ]
    ]
   },
   {
    "title": "Hem proteinleri ve sitokromlar",
    "items": [
     [
      "Bakterial hemoglobin",
      "pdb:3TLD",
      "3TLD · 1,9 Å"
     ],
     [
      "Dehaloperoksidaz A",
      "pdb:4HSW",
      "4HSW · 1,2 Å"
     ],
     [
      "Dehaloperoksidaz B",
      "pdb:8VQS",
      "8VQS · 2,0 Å"
     ],
     [
      "Ekstraselular giant hemoglobin major globin alt birimi B1",
      "pdb:2ZFO",
      "2ZFO · 1,9 Å"
     ],
     [
      "Flavohemoprotein",
      "pdb:1GVH",
      "1GVH · 2,2 Å"
     ],
     [
      "Giant hemoglobin B1b globin zinciri",
      "pdb:7E98",
      "7E98 · 2,2 Å"
     ],
     [
      "Globin",
      "pdb:2W31",
      "2W31 · 1,5 Å"
     ],
     [
      "Globin-lik protein",
      "pdb:2WTG",
      "2WTG · 1,5 Å"
     ],
     [
      "Grup 1 trunkated hemoglobin",
      "pdb:3AQ5",
      "3AQ5 · 1,8 Å"
     ],
     [
      "Hemoglobin",
      "pdb:2VHB",
      "2VHB · 1,8 Å"
     ],
     [
      "Hemoglobin (oksi)",
      "pdb:1ASH",
      "1ASH · 2,1 Å"
     ],
     [
      "Hemoglobin alt birimi α-1",
      "pdb:3NFE",
      "3NFE · 2,0 Å"
     ],
     [
      "Hemoglobin alt birimi β",
      "pdb:5URC",
      "5URC · 1,9 Å"
     ],
     [
      "Hemoglobin II",
      "pdb:3PI1",
      "3PI1 · 2,0 Å"
     ],
     [
      "Hemoglobin III",
      "pdb:3PT7",
      "3PT7 · 2,1 Å"
     ],
     [
      "Hemoglobin β zinciri",
      "pdb:1IWH",
      "1IWH · 1,6 Å"
     ],
     [
      "Hemoglobin-lik protein hbn",
      "pdb:1S56",
      "1S56 · 2,4 Å"
     ],
     [
      "İzolated zinciri D gigant hemoglobin glososkoleks paulistus",
      "pdb:4WCH",
      "4WCH · 2,0 Å"
     ],
     [
      "Leghemoglobin a",
      "pdb:1FSL",
      "1FSL · 2,3 Å"
     ],
     [
      "Leghemoglobin a (nikotinat met)",
      "pdb:1LH6",
      "1LH6 · 2,0 Å"
     ],
     [
      "Mioglobin",
      "pdb:4MBN",
      "4MBN · 2,0 Å"
     ],
     [
      "Non-legum hemoglobin",
      "pdb:3QQR",
      "3QQR · 2,2 Å"
     ],
     [
      "Non-simbiotik hemoglobin",
      "pdb:3QQQ",
      "3QQQ · 1,8 Å"
     ],
     [
      "Non-simbiotik hemoglobin 1",
      "pdb:2GNW",
      "2GNW · 2,4 Å"
     ],
     [
      "Nöral globin",
      "pdb:1KR7",
      "1KR7 · 1,5 Å"
     ],
     [
      "Nöral hemoglobin",
      "pdb:4F6I",
      "4F6I · 1,6 Å"
     ],
     [
      "Nöroglobin",
      "pdb:4B4Y",
      "4B4Y · 2,3 Å"
     ],
     [
      "Protein (hemoglobin)",
      "pdb:3VHB",
      "3VHB · 2,1 Å"
     ],
     [
      "Protoglobin",
      "pdb:3ZJQ",
      "3ZJQ · 1,9 Å"
     ],
     [
      "Sitokrom b5 tip B",
      "pdb:3MUS",
      "3MUS · 2,0 Å"
     ],
     [
      "Sitokrom k",
      "pdb:2D0S",
      "2D0S · 2,2 Å"
     ],
     [
      "Sülfit:sitokrom k oksidoreduktaz alt birimi B",
      "pdb:2BLF",
      "2BLF · 1,8 Å"
     ],
     [
      "Termoglobin",
      "pdb:7DIH",
      "7DIH · 1,5 Å"
     ]
    ]
   },
   {
    "title": "Oksidoredüktazlar",
    "items": [
     [
      "Aldehit reduktaz",
      "pdb:1CWN",
      "1CWN · 2,0 Å"
     ],
     [
      "Aldo-keto reduktaz famili 1 member B1",
      "pdb:8FH5",
      "8FH5 · 1,6 Å"
     ],
     [
      "Aldo-keto reduktaz famili 1 member B10",
      "pdb:4GQ0",
      "4GQ0 · 2,1 Å"
     ],
     [
      "Aldo-keto reduktaz famili 1 member C1",
      "pdb:3NTY",
      "3NTY · 1,9 Å"
     ],
     [
      "Aldo-keto reduktaz famili 1 member C2",
      "pdb:4JQ3",
      "4JQ3 · 1,8 Å"
     ],
     [
      "Aldo-keto reduktaz famili 1 member C3",
      "pdb:4WDT",
      "4WDT · 1,5 Å"
     ],
     [
      "Aldo-keto reduktaz famili 1, member C21",
      "pdb:2P5N",
      "2P5N · 1,8 Å"
     ],
     [
      "Aldoz reduktaz",
      "pdb:1AH0",
      "1AH0 · 2,3 Å"
     ],
     [
      "Alkol dehidrogenaz",
      "pdb:3CV7",
      "3CV7 · 2,4 Å"
     ],
     [
      "Alkol dehidrogenaz [NADP+]",
      "pdb:3FX4",
      "3FX4 · 2,0 Å"
     ],
     [
      "Alkol dehidrogenaz iqhd",
      "pdb:4QGS",
      "4QGS · 1,7 Å"
     ],
     [
      "Ant",
      "pdb:4Y0K",
      "4Y0K · 2,2 Å"
     ],
     [
      "D-Arabinoz dehidrogenaz [NAD(P)+] ağır zinciri",
      "pdb:4IJR",
      "4IJR · 2,0 Å"
     ],
     [
      "Dehidrogenaz/reduktaz SDR famili member 9",
      "pdb:9B2G",
      "9B2G · 2,0 Å"
     ],
     [
      "Dihidrodiol dehidrogenaz",
      "pdb:5UXF",
      "5UXF · 1,5 Å"
     ],
     [
      "2,5-Diketo-D-glukonik asit reduktaz",
      "pdb:1VP5",
      "1VP5 · 2,4 Å"
     ],
     [
      "Fr-1 protein",
      "pdb:1FRB",
      "1FRB · 1,7 Å"
     ],
     [
      "Gliseraldehid-3-fosfat dehidrogenaz (nadp+)",
      "pdb:1UXQ",
      "1UXQ · 2,4 Å"
     ],
     [
      "Glukoz dehidrogenaz",
      "pdb:2CDA",
      "2CDA · 2,3 Å"
     ],
     [
      "Hidroksifenilpiruvat reduktaz",
      "pdb:3BAZ",
      "3BAZ · 2,2 Å"
     ],
     [
      "3(17)α-Hidroksisteroid dehidrogenaz",
      "pdb:2IPG",
      "2IPG · 1,9 Å"
     ],
     [
      "Hipotetikal oksidoreduktaz idfi",
      "pdb:4IM7",
      "4IM7 · 1,9 Å"
     ],
     [
      "Karbonil reduktaz [NADPH] 1",
      "pdb:2PFG",
      "2PFG · 1,5 Å"
     ],
     [
      "Karbonil reduktaz/20β-hidroksisteroid dehidrogenaz",
      "pdb:1N5D",
      "1N5D · 2,3 Å"
     ],
     [
      "Kinon oksidoreduktaz",
      "pdb:2J8Z",
      "2J8Z · 2,5 Å"
     ],
     [
      "Laktaldehid dehidrogenaz",
      "pdb:2IMP",
      "2IMP · 2,1 Å"
     ],
     [
      "Laktaldehid reduktaz",
      "pdb:7QNH",
      "7QNH · 2,2 Å"
     ],
     [
      "L-laktat/malat dehidrogenaz",
      "pdb:1HYE",
      "1HYE · 1,9 Å"
     ],
     [
      "NADH-Dependent FMN reduktaz",
      "pdb:4LTN",
      "4LTN · 2,0 Å"
     ],
     [
      "Oksidoreduktaz, şort zinciri dehidrogenaz/reduktaz famili protein",
      "pdb:5GT9",
      "5GT9 · 1,7 Å"
     ],
     [
      "3-Okso-5-β-steroid 4-dehidrogenaz",
      "pdb:3DOP",
      "3DOP · 2,0 Å"
     ],
     [
      "Retinal dehidrogenaz 1",
      "pdb:4X4L",
      "4X4L · 1,9 Å"
     ],
     [
      "Siklik AMP-AMP-GMP",
      "pdb:6M7K",
      "6M7K · 1,1 Å"
     ]
    ]
   },
   {
    "title": "Transferazlar",
    "items": [
     [
      "Asetat koa-transferaz α alt birimi",
      "pdb:1K6D",
      "1K6D · 1,9 Å"
     ],
     [
      "CG18548-PA (IP02196p) (IP02193p)",
      "pdb:3F6F",
      "3F6F · 1,6 Å"
     ],
     [
      "Glutatiyon s-transferaz",
      "pdb:1GTA",
      "1GTA · 2,4 Å"
     ],
     [
      "Glutatiyon S-transferaz 1",
      "pdb:2HNL",
      "2HNL · 2,0 Å"
     ],
     [
      "Glutatiyon S-transferaz 2",
      "pdb:3ERG",
      "3ERG · 2,2 Å"
     ],
     [
      "Glutatiyon S-transferaz 26 kda",
      "pdb:1M9A",
      "1M9A · 2,1 Å"
     ],
     [
      "Glutatiyon S-transferaz 26kda",
      "pdb:1M99",
      "1M99 · 2,3 Å"
     ],
     [
      "Glutatiyon s-transferaz 28 kda",
      "pdb:2C80",
      "2C80 · 2,3 Å"
     ],
     [
      "Glutatiyon S-transferaz 3",
      "pdb:1VF2",
      "1VF2 · 2,1 Å"
     ],
     [
      "Glutatiyon S-transferaz A3-3",
      "pdb:1TDI",
      "1TDI · 2,4 Å"
     ],
     [
      "Glutatiyon S-transferaz alanı protein",
      "pdb:4W66",
      "4W66 · 2,4 Å"
     ],
     [
      "Glutatiyon S-transferaz glig",
      "pdb:7NCM",
      "7NCM · 1,7 Å"
     ],
     [
      "Glutatiyon s-transferaz iii",
      "pdb:1AW9",
      "1AW9 · 2,2 Å"
     ],
     [
      "Glutatiyon S-transferaz klas-mu 26 kda izozim",
      "pdb:6N8U",
      "6N8U · 2,0 Å"
     ],
     [
      "Glutatiyon S-transferaz klas-mu 28 kda izozim",
      "pdb:8ALS",
      "8ALS · 2,3 Å"
     ],
     [
      "Glutatiyon S-transferaz sigma",
      "pdb:3VUR",
      "3VUR · 1,4 Å"
     ],
     [
      "Glutatiyon S-transferaz teta-2",
      "pdb:4MPF",
      "4MPF · 2,1 Å"
     ],
     [
      "Glutatiyon s-transferaz α",
      "pdb:1AGS",
      "1AGS · 2,5 Å"
     ],
     [
      "Glutatiyon S-transferaz δ",
      "pdb:8Z3B",
      "8Z3B · 2,3 Å"
     ],
     [
      "Glutatiyon transferaz",
      "pdb:1R5A",
      "1R5A · 2,5 Å"
     ],
     [
      "Glutatiyon transferaz GST1-4",
      "pdb:3F63",
      "3F63 · 1,8 Å"
     ],
     [
      "Glutatiyon transferaz ksi 3 trametes versikolor",
      "pdb:6GCA",
      "6GCA · 2,3 Å"
     ],
     [
      "4-Hidroksibutirat koa-transferaz",
      "pdb:3EH7",
      "3EH7 · 2,0 Å"
     ],
     [
      "Hipotetikal protein ifdv",
      "pdb:1Q6Y",
      "1Q6Y · 2,0 Å"
     ],
     [
      "ε-Klas glutatiyon S-transferaz",
      "pdb:2IL3",
      "2IL3 · 2,2 Å"
     ],
     [
      "Klas pi gst glutatiyon s-transferaz",
      "pdb:2GSR",
      "2GSR · 2,1 Å"
     ],
     [
      "Klas-mu glutatiyon s-transferaz",
      "pdb:1GSU",
      "1GSU · 1,9 Å"
     ],
     [
      "Krotonobetainil-koa:karnitin koa-transferaz",
      "pdb:1XVU",
      "1XVU · 2,4 Å"
     ],
     [
      "Laktoilglutatiyon",
      "pdb:1AXD",
      "1AXD · 2,5 Å"
     ],
     [
      "Lösil/fenilalanil-trna--protein transferaz",
      "pdb:2DPS",
      "2DPS · 2,4 Å"
     ],
     [
      "Ro-klas glutatiyon S-transferaz",
      "pdb:3QAV",
      "3QAV · 2,1 Å"
     ],
     [
      "Sakaromises serevisie gt2",
      "pdb:3IBH",
      "3IBH · 2,1 Å"
     ],
     [
      "Sigma-tip glutatiyon S-transferaz",
      "pdb:9DDL",
      "9DDL · 1,3 Å"
     ]
    ]
   },
   {
    "title": "Hidrolazlar ve esterazlar",
    "items": [
     [
      "Asetil esteraz/lipaz",
      "pdb:9IZT",
      "9IZT · 1,8 Å"
     ],
     [
      "Asetilksilan esteraz I",
      "pdb:7TOK",
      "7TOK · 2,5 Å"
     ],
     [
      "Bil salt aktivated lipaz",
      "pdb:1F6W",
      "1F6W · 2,3 Å"
     ],
     [
      "Brefeldin a esteraz",
      "pdb:1JKM",
      "1JKM · 1,9 Å"
     ],
     [
      "Diasilgliserol lipaz",
      "pdb:5XK2",
      "5XK2 · 1,7 Å"
     ],
     [
      "Estd11",
      "pdb:7AT4",
      "7AT4 · 1,7 Å"
     ],
     [
      "Estd11 S144A",
      "pdb:7AT2",
      "7AT2 · 1,4 Å"
     ],
     [
      "Esteraz",
      "pdb:3H2G",
      "3H2G · 1,9 Å"
     ],
     [
      "Esteraz/lipaz",
      "pdb:3V9A",
      "3V9A · 2,1 Å"
     ],
     [
      "Feruloil esteraz a",
      "pdb:1USW",
      "1USW · 2,5 Å"
     ],
     [
      "Fosfolipaz A1",
      "pdb:4HYQ",
      "4HYQ · 1,8 Å"
     ],
     [
      "GDSL-Famili esteraz",
      "pdb:8HWO",
      "8HWO · 2,0 Å"
     ],
     [
      "α/β Hidrolaz",
      "pdb:7COF",
      "7COF · 1,1 Å"
     ],
     [
      "α/β Hidrolaz famili protein",
      "pdb:5O7G",
      "5O7G · 1,9 Å"
     ],
     [
      "α/β Hidrolaz fold-3 alanı-kontaining protein",
      "pdb:9WNY",
      "9WNY · 2,0 Å"
     ],
     [
      "α/β-Hidrolaz makrolid esteraz estks",
      "pdb:11TW",
      "11TW · 2,0 Å"
     ],
     [
      "İzoamil asetat-hidrolizing esteraz",
      "pdb:3MIL",
      "3MIL · 1,6 Å"
     ],
     [
      "Koe",
      "pdb:6UQZ",
      "6UQZ · 1,4 Å"
     ],
     [
      "Kolesterol esteraz",
      "pdb:2BCE",
      "2BCE · 1,6 Å"
     ],
     [
      "Kolipaz",
      "pdb:1LPB",
      "1LPB · 2,5 Å"
     ],
     [
      "Lipaz",
      "pdb:1TIB",
      "1TIB · 1,8 Å"
     ],
     [
      "Lipaz b",
      "pdb:1LBT",
      "1LBT · 2,5 Å"
     ],
     [
      "Lipaz-esteraz related protein",
      "pdb:3E0X",
      "3E0X · 1,4 Å"
     ],
     [
      "Lipaz/asilhidrolaz",
      "pdb:1YZF",
      "1YZF · 1,9 Å"
     ],
     [
      "Lisofosfolipaz A",
      "pdb:8A24",
      "8A24 · 2,4 Å"
     ],
     [
      "Lisofosfolipaz L1-lik esteraz",
      "pdb:9OTV",
      "9OTV · 1,9 Å"
     ],
     [
      "Multidomain esteraz",
      "pdb:8TSE",
      "8TSE · 1,3 Å"
     ],
     [
      "Olası lipaz G-D-S-L famili",
      "pdb:1VJG",
      "1VJG · 2,0 Å"
     ],
     [
      "Olası lipaz/esteraz",
      "pdb:3D3N",
      "3D3N · 2,5 Å"
     ],
     [
      "Rp2 lipaz",
      "pdb:1GPL",
      "1GPL · 2,0 Å"
     ],
     [
      "Seluloz-bağlayıcı GDSL lipaz/asilhidrolaz",
      "pdb:9L1R",
      "9L1R · 1,5 Å"
     ],
     [
      "SGNH hidrolaz",
      "pdb:7TOG",
      "7TOG · 1,4 Å"
     ],
     [
      "Triasilgliserol lipaz",
      "pdb:8ZE9",
      "8ZE9 · 2,4 Å"
     ]
    ]
   },
   {
    "title": "Liyazlar ve izomerazlar",
    "items": [
     [
      "Argininosuksinat liaz",
      "pdb:6RXA",
      "6RXA · 1,4 Å"
     ],
     [
      "Arilmalonat dekarboksilaz",
      "pdb:3DG9",
      "3DG9 · 1,5 Å"
     ],
     [
      "Aspartat rasemaz",
      "pdb:5YBW",
      "5YBW · 1,9 Å"
     ],
     [
      "E enoil-koa hidrataz eka8",
      "pdb:3PZK",
      "3PZK · 2,2 Å"
     ],
     [
      "Enoil koa hidrataz/izomeraz (krotonaz)",
      "pdb:3I47",
      "3I47 · 1,6 Å"
     ],
     [
      "Enoil-koa hidrataz",
      "pdb:6IJK",
      "6IJK · 2,0 Å"
     ],
     [
      "Enoil-koa hidrataz alt birimi I",
      "pdb:2PBP",
      "2PBP · 1,8 Å"
     ],
     [
      "Enoil-koa hidrataz alt birimi II",
      "pdb:2EJ5",
      "2EJ5 · 2,0 Å"
     ],
     [
      "Enoil-koa hidrataz eka1",
      "pdb:3QXI",
      "3QXI · 2,2 Å"
     ],
     [
      "Enoil-koa hidrataz, mitokondrial",
      "pdb:9RGQ",
      "9RGQ · 2,0 Å"
     ],
     [
      "Enoil-koa hidrataz, mitokondrial, olası",
      "pdb:9QWV",
      "9QWV · 2,0 Å"
     ],
     [
      "Enoil-koa hidrataz/izomeraz",
      "pdb:4JCS",
      "4JCS · 1,8 Å"
     ],
     [
      "Enoil-koa hidrataz/izomeraz famili protein",
      "pdb:4IZB",
      "4IZB · 1,5 Å"
     ],
     [
      "Fati asit multifunktional protein (atmfp2)",
      "pdb:2WTB",
      "2WTB · 2,5 Å"
     ],
     [
      "Feruloil-koa hidrataz/liaz",
      "pdb:7XWC",
      "7XWC · 2,0 Å"
     ],
     [
      "N-(5'fosforibosil)antranilat izomeraz",
      "pdb:1PII",
      "1PII · 2,0 Å"
     ],
     [
      "3-Hidroksiasil-[asil-karier-protein] dehidrataz fabz",
      "pdb:5BUW",
      "5BUW · 1,8 Å"
     ],
     [
      "β Hidroksiasil-asil karier protein dehidrataz",
      "pdb:1ZHG",
      "1ZHG · 2,4 Å"
     ],
     [
      "3-Hidroksibutiril-koa dehidrataz",
      "pdb:5JBW",
      "5JBW · 2,0 Å"
     ],
     [
      "3-Hidroksidekanoil-[asil-karier-protein] dehidrataz",
      "pdb:6B7J",
      "6B7J · 1,4 Å"
     ],
     [
      "Hidroksisinamoil-koa hidrataz-liaz",
      "pdb:6L3O",
      "6L3O · 1,6 Å"
     ],
     [
      "İndol-3-gliserol-fosfat sintaz",
      "pdb:1JCM",
      "1JCM · 2,1 Å"
     ],
     [
      "3-İzopropilmalat dehidrataz smal alt birimi",
      "pdb:1V7L",
      "1V7L · 2,0 Å"
     ],
     [
      "İzopropilmalat/sitramalat izomeraz larg alt birimi",
      "pdb:4KP1",
      "4KP1 · 1,8 Å"
     ],
     [
      "Kains: A",
      "pdb:6ZM9",
      "6ZM9 · 1,4 Å"
     ],
     [
      "Kalkon-flavonon izomeraz famili protein",
      "pdb:8DLD",
      "8DLD · 1,9 Å"
     ],
     [
      "3-Karboksi-cis,cis-mukonat sikloizomeraz",
      "pdb:1Q5N",
      "1Q5N · 2,3 Å"
     ],
     [
      "D-Manonat dehidrataz",
      "pdb:3BDK",
      "3BDK · 2,5 Å"
     ],
     [
      "Olası enoil-koa hidrataz/izomeraz",
      "pdb:3RSI",
      "3RSI · 2,0 Å"
     ],
     [
      "(r)-Spesifik enoil-koa hidrataz",
      "pdb:1IQ6",
      "1IQ6 · 1,5 Å"
     ],
     [
      "Rv0130",
      "pdb:2C2I",
      "2C2I · 1,8 Å"
     ],
     [
      "(S)-Hidroksinitril liaz",
      "pdb:8SNI",
      "8SNI · 2,0 Å"
     ],
     [
      "Şort-zinciri-enoil-koa hidrataz",
      "pdb:5Z7R",
      "5Z7R · 2,2 Å"
     ]
    ]
   },
   {
    "title": "Ligazlar ve sentetazlar",
    "items": [
     [
      "Alanil-trna sintetaz",
      "pdb:1RIQ",
      "1RIQ · 2,1 Å"
     ],
     [
      "Asparagin sintetaz a",
      "pdb:4LNS",
      "4LNS · 2,2 Å"
     ],
     [
      "Asparaginil-trna sintetaz",
      "pdb:1X56",
      "1X56 · 2,0 Å"
     ],
     [
      "Aspartil-trna sintetaz 2",
      "pdb:1N9W",
      "1N9W · 2,3 Å"
     ],
     [
      "Folilpoliglutamat sintetaz",
      "pdb:1FGS",
      "1FGS · 2,4 Å"
     ],
     [
      "Fosforibosil-glisinamit (GAR) sintetaz",
      "pdb:7LVO",
      "7LVO · 2,0 Å"
     ],
     [
      "Glutamat--trna ligaz 1",
      "pdb:6B1P",
      "6B1P · 2,5 Å"
     ],
     [
      "Glutamil-trna sintetaz",
      "pdb:1GLN",
      "1GLN · 2,5 Å"
     ],
     [
      "Glutamil-trna sintetaz 1",
      "pdb:2O5R",
      "2O5R · 2,3 Å"
     ],
     [
      "Glutamil-trna sintetaz 2",
      "pdb:3AFH",
      "3AFH · 2,0 Å"
     ],
     [
      "Glutaminil-trna sintetaz",
      "pdb:2HZ7",
      "2HZ7 · 2,3 Å"
     ],
     [
      "Histidil-trna sintetaz",
      "pdb:1H4V",
      "1H4V · 2,4 Å"
     ],
     [
      "Lizin--trna ligaz",
      "pdb:9YJN",
      "9YJN · 2,1 Å"
     ],
     [
      "Metiyonil-trna sintetaz",
      "pdb:4QRD",
      "4QRD · 2,0 Å"
     ],
     [
      "Metiyonin--trna ligaz",
      "pdb:9V9F",
      "9V9F · 2,0 Å"
     ],
     [
      "Pirolisil-trna sintetaz",
      "pdb:2ZCE",
      "2ZCE · 1,8 Å"
     ],
     [
      "Probabl treonil-trna sintetaz 1",
      "pdb:3A31",
      "3A31 · 2,5 Å"
     ],
     [
      "Prolil-trna sintetaz (prors)",
      "pdb:7FAM",
      "7FAM · 2,4 Å"
     ],
     [
      "Prolin--trna ligaz",
      "pdb:9YON",
      "9YON · 2,4 Å"
     ],
     [
      "Rna (70-mer)",
      "pdb:5UD5",
      "5UD5 · 2,3 Å"
     ],
     [
      "Seril-trna sintetaz, sitoplasmik",
      "pdb:3QNE",
      "3QNE · 2,0 Å"
     ],
     [
      "Serin--trna ligaz",
      "pdb:9QMP",
      "9QMP · 2,5 Å"
     ],
     [
      "Serin--trna ligaz, sitoplasmik",
      "pdb:8P1Z",
      "8P1Z · 2,3 Å"
     ],
     [
      "Süksinil-koa ligaz [ADP-forming] alt birimi α",
      "pdb:2YV1",
      "2YV1 · 1,7 Å"
     ],
     [
      "Süksinil-koa ligaz [GDP-forming] alt birimi β, mitokondrial",
      "pdb:5CAE",
      "5CAE · 2,2 Å"
     ],
     [
      "Süksinil-koa ligaz [GDP-forming] β-zinciri, mitokondrial",
      "pdb:2FP4",
      "2FP4 · 2,1 Å"
     ],
     [
      "Süksinil-koa sintetaz α zinciri",
      "pdb:1OI7",
      "1OI7 · 1,2 Å"
     ],
     [
      "Süksinil-koa sintetaz, β zinciri",
      "pdb:1EUC",
      "1EUC · 2,1 Å"
     ],
     [
      "C-Terminal alanı metiyonil-trna sintetaz",
      "pdb:1MKH",
      "1MKH · 2,0 Å"
     ],
     [
      "Tirosil-trna sintetaz",
      "pdb:2TS1",
      "2TS1 · 2,3 Å"
     ],
     [
      "Treonil-trna sintetaz",
      "pdb:2HL0",
      "2HL0 · 1,9 Å"
     ],
     [
      "Treonin--trna ligaz",
      "pdb:6VU9",
      "6VU9 · 2,2 Å"
     ],
     [
      "Valil-trna sintetaz",
      "pdb:1WK9",
      "1WK9 · 1,8 Å"
     ]
    ]
   },
   {
    "title": "Taşıma ve bağlanma proteinleri",
    "items": [
     [
      "Abk transporter periplasmik-bağlayıcı protein itfq",
      "pdb:2VK2",
      "2VK2 · 1,2 Å"
     ],
     [
      "ADP-Ribosilation faktörü bağlayıcı protein GGA1",
      "pdb:1J2J",
      "1J2J · 1,6 Å"
     ],
     [
      "Dipeptid-bağlayıcı protein",
      "pdb:1DPE",
      "1DPE · 2,0 Å"
     ],
     [
      "Epsin-3",
      "pdb:3ONK",
      "3ONK · 2,1 Å"
     ],
     [
      "4F2 sel-surfaz antigen ağır zinciri",
      "pdb:2DH2",
      "2DH2 · 2,1 Å"
     ],
     [
      "Glutamat [NMDA] reseptörü alt birimi zeta-1 peptid",
      "pdb:3BYA",
      "3BYA · 1,9 Å"
     ],
     [
      "Glutamin bağlayıcı protein",
      "pdb:1GGG",
      "1GGG · 2,3 Å"
     ],
     [
      "GTP-Bağlayıcı nuklear protein ran",
      "pdb:7MO3",
      "7MO3 · 2,0 Å"
     ],
     [
      "Kalmodulin",
      "pdb:1UP5",
      "1UP5 · 1,9 Å"
     ],
     [
      "Kalmodulin-1",
      "pdb:6CZQ",
      "6CZQ · 2,2 Å"
     ],
     [
      "Kalsekuestrin",
      "pdb:1A8Y",
      "1A8Y · 2,4 Å"
     ],
     [
      "Kalsekuestrin-1",
      "pdb:3TRP",
      "3TRP · 1,9 Å"
     ],
     [
      "Kalsiyum releaz-aktivated kalsiyum kanel protein 1",
      "pdb:4EHQ",
      "4EHQ · 1,9 Å"
     ],
     [
      "Kation efluks sistem protein kusf",
      "pdb:2VB3",
      "2VB3 · 2,3 Å"
     ],
     [
      "A-Kinaz ankor protein 5",
      "pdb:5NIN",
      "5NIN · 1,7 Å"
     ],
     [
      "Kinesin",
      "pdb:2KIN",
      "2KIN · 2,0 Å"
     ],
     [
      "Kinesin-1 ağır zinciri",
      "pdb:9L7E",
      "9L7E · 2,4 Å"
     ],
     [
      "Kinesin-lik protein",
      "pdb:5LT0",
      "5LT0 · 2,0 Å"
     ],
     [
      "Lö/il/val-bağlayıcı protein",
      "pdb:1Z17",
      "1Z17 · 2,0 Å"
     ],
     [
      "Lösin",
      "pdb:2LIV",
      "2LIV · 2,4 Å"
     ],
     [
      "Lösin-bağlayıcı protein",
      "pdb:2LBP",
      "2LBP · 2,4 Å"
     ],
     [
      "Lösin-spesifik bağlayıcı protein",
      "pdb:1USG",
      "1USG · 1,5 Å"
     ],
     [
      "D-maltodekstrin bağlayıcı protein",
      "pdb:1DMB",
      "1DMB · 1,8 Å"
     ],
     [
      "Maltodekstrin-bağlayıcı protein",
      "pdb:1ANF",
      "1ANF · 1,7 Å"
     ],
     [
      "D-Metiyonin-bağlayıcı lipoprotein metq",
      "pdb:4YAH",
      "4YAH · 1,6 Å"
     ],
     [
      "Mrna eksport faktörü MEX67",
      "pdb:6EXZ",
      "6EXZ · 1,3 Å"
     ],
     [
      "Nikel ABC transporter, nikel/metalofor periplasmik bağlayıcı protein",
      "pdb:8SPM",
      "8SPM · 2,1 Å"
     ],
     [
      "Nitrik oksit sintaz, brain",
      "pdb:8BI8",
      "8BI8 · 1,6 Å"
     ],
     [
      "Olası periplasm bağlayıcı protein",
      "pdb:7W8F",
      "7W8F · 1,9 Å"
     ],
     [
      "Peptid şort transient reseptörü potential kanel 4",
      "pdb:7CQP",
      "7CQP · 1,9 Å"
     ],
     [
      "Periplasmik murein peptid-bağlayıcı protein",
      "pdb:3O9P",
      "3O9P · 2,1 Å"
     ],
     [
      "Protein (gtp-bağlayıcı protein ran)",
      "pdb:1BYU",
      "1BYU · 2,1 Å"
     ],
     [
      "Spermidin/putresin-bağlayıcı protein",
      "pdb:1POT",
      "1POT · 1,8 Å"
     ]
    ]
   },
   {
    "title": "Yapısal ve motor proteinler",
    "items": [
     [
      "Aktin, α skeletal muskl",
      "pdb:2FF3",
      "2FF3 · 2,0 Å"
     ],
     [
      "Distrofin",
      "pdb:1EG4",
      "1EG4 · 2,0 Å"
     ],
     [
      "Melanofilin",
      "pdb:4LX2",
      "4LX2 · 1,5 Å"
     ],
     [
      "Spindl pol bodi komponent 110",
      "pdb:4DS7",
      "4DS7 · 2,1 Å"
     ],
     [
      "Transforming protein roa,rak gtpaz-aktivating protein 1",
      "pdb:5C2K",
      "5C2K · 1,4 Å"
     ]
    ]
   },
   {
    "title": "Şaperonlar ve ısı şoku proteinleri",
    "items": [
     [
      "Alkalin fosfataz peptid",
      "pdb:7N6J",
      "7N6J · 2,0 Å"
     ],
     [
      "Antibakterial protein PR-39",
      "pdb:4EZO",
      "4EZO · 1,9 Å"
     ],
     [
      "Antimikrobial peptid onkosin",
      "pdb:3QNJ",
      "3QNJ · 2,3 Å"
     ],
     [
      "Apidesin",
      "pdb:4F00",
      "4F00 · 1,9 Å"
     ],
     [
      "Apidesin peptid parçası",
      "pdb:4E81",
      "4E81 · 1,9 Å"
     ],
     [
      "APO-Monomer",
      "pdb:4EZP",
      "4EZP · 1,6 Å"
     ],
     [
      "Heat şok 70 kda protein D",
      "pdb:2OP6",
      "2OP6 · 1,9 Å"
     ],
     [
      "Heat şok 70 kda protein F",
      "pdb:3DQG",
      "3DQG · 1,7 Å"
     ],
     [
      "Heat şok kognat 90 kda protein",
      "pdb:4XDM",
      "4XDM · 1,5 Å"
     ],
     [
      "Heat şok protein 16",
      "pdb:3W1Z",
      "3W1Z · 2,4 Å"
     ],
     [
      "Heat şok protein 83",
      "pdb:3O6O",
      "3O6O · 2,0 Å"
     ],
     [
      "Heat şok protein hsp20",
      "pdb:4YL9",
      "4YL9 · 2,4 Å"
     ],
     [
      "Heat şok protein hsp33",
      "pdb:1HW7",
      "1HW7 · 2,2 Å"
     ],
     [
      "Heat şok protein SSA4",
      "pdb:3UPV",
      "3UPV · 1,6 Å"
     ],
     [
      "Heat şok protein-related protein",
      "pdb:4FEI",
      "4FEI · 2,4 Å"
     ],
     [
      "Heliosin",
      "pdb:4EZT",
      "4EZT · 2,0 Å"
     ],
     [
      "Hsp70 CHAPERONE dnak",
      "pdb:4JNF",
      "4JNF · 1,6 Å"
     ],
     [
      "HSP70/dnak substrat peptid: NRLLLTG",
      "pdb:4R5I",
      "4R5I · 2,0 Å"
     ],
     [
      "İnhibitörü peptid",
      "pdb:3DPP",
      "3DPP · 2,5 Å"
     ],
     [
      "İsku rekognition peptid",
      "pdb:1U00",
      "1U00 · 1,9 Å"
     ],
     [
      "Kaperon dnak",
      "pdb:8D1W",
      "8D1W · 2,1 Å"
     ],
     [
      "Kaperon protein dnak",
      "pdb:4F01",
      "4F01 · 1,4 Å"
     ],
     [
      "Kaperon protein htpg",
      "pdb:2IOR",
      "2IOR · 1,6 Å"
     ],
     [
      "Katelisidin-3",
      "pdb:4JWD",
      "4JWD · 1,9 Å"
     ],
     [
      "Olası tanımlanmamış protein ST1653",
      "pdb:3AAC",
      "3AAC · 2,4 Å"
     ],
     [
      "Pirokorisin",
      "pdb:4EZN",
      "4EZN · 1,8 Å"
     ],
     [
      "Prolin rik bombesin-related protein",
      "pdb:4EZV",
      "4EZV · 2,1 Å"
     ],
     [
      "Sintetik peptid ELPLVKI",
      "pdb:4EZZ",
      "4EZZ · 2,0 Å"
     ],
     [
      "Sintetik peptid NRLILTG",
      "pdb:4EZY",
      "4EZY · 1,9 Å"
     ],
     [
      "Sintetik peptid NRLMLTG",
      "pdb:4EZX",
      "4EZX · 1,7 Å"
     ],
     [
      "Smal heat şok protein",
      "pdb:2BOL",
      "2BOL · 2,5 Å"
     ],
     [
      "Smal heat şok protein stsp14.0",
      "pdb:3VQL",
      "3VQL · 1,9 Å"
     ],
     [
      "Substrat peptid (7 residues)",
      "pdb:1DKZ",
      "1DKZ · 2,0 Å"
     ]
    ]
   },
   {
    "title": "RNA yapıları ve ribozimler",
    "items": [
     [
      "Glms ribozim substrat RNA",
      "pdb:2Z74",
      "2Z74 · 2,2 Å"
     ],
     [
      "Rna (68-mer)",
      "pdb:7V9E",
      "7V9E · 2,3 Å"
     ]
    ]
   },
   {
    "title": "DNA yapıları",
    "items": [
     [
      "ATP-Dependent DNA helikaz PIF1",
      "pdb:6HPH",
      "6HPH · 1,1 Å"
     ],
     [
      "5'-D(*gp*(k38)p*gp*ap*gp*ap*gp*k)-3'",
      "pdb:1V3O",
      "1V3O · 1,7 Å"
     ],
     [
      "5'-D(*gp*(kbr)p*gp*ap*gp*ap*gp*k)-3'",
      "pdb:1V3N",
      "1V3N · 1,8 Å"
     ],
     [
      "Dna (27-mer)",
      "pdb:4I7Y",
      "4I7Y · 2,4 Å"
     ],
     [
      "Dna (5'-d(*ap*kp*tp*gp*tp*ap*kp*gp*tp*ap*kp*ap*gp*t)-3')",
      "pdb:6KCS",
      "6KCS · 2,1 Å"
     ],
     [
      "Dna (5'-d(*kp*kp*ap*gp*gp*kp*(bru)p*gp*kp*ap*a)-3')",
      "pdb:6TZR",
      "6TZR · 2,4 Å"
     ],
     [
      "Dna (5'-d(*kp*kp*ap*gp*gp*kp*tp*gp*kp*ap*a)-3')",
      "pdb:6TZQ",
      "6TZQ · 2,3 Å"
     ],
     [
      "Nu172, dna (26-mer)",
      "pdb:6EVV",
      "6EVV · 2,5 Å"
     ]
    ]
   },
   {
    "title": "Lektinler ve karbonhidrat bağlayanlar",
    "items": [
     [
      "N-Asetilglukosamin-spesifik lektin",
      "pdb:6M5M",
      "6M5M · 1,7 Å"
     ],
     [
      "Bark aglutinin i, polipeptid a",
      "pdb:1FNZ",
      "1FNZ · 2,0 Å"
     ],
     [
      "Dls-lis-sis-lis-lö-sis-lis-lis-nh2",
      "pdb:5I8X",
      "5I8X · 1,9 Å"
     ],
     [
      "Dls-lis-sis-lis-lö-sis-lö-lis-nh2",
      "pdb:5I8M",
      "5I8M · 2,1 Å"
     ],
     [
      "Fukosilated miksed-kiraliti peptid FHP31",
      "pdb:8AOO",
      "8AOO · 1,2 Å"
     ],
     [
      "Fukoz-bağlayıcı lektin",
      "pdb:7NEW",
      "7NEW · 2,0 Å"
     ],
     [
      "Fukoz-bağlayıcı lektin pa-iil",
      "pdb:5A6Y",
      "5A6Y · 1,4 Å"
     ],
     [
      "Hipotetikal protein lekb",
      "pdb:1OVS",
      "1OVS · 1,8 Å"
     ],
     [
      "Kfukr46D",
      "pdb:6Y0W",
      "6Y0W · 2,1 Å"
     ],
     [
      "Koral tree lektin",
      "pdb:1LTE",
      "1LTE · 2,0 Å"
     ],
     [
      "Lektin",
      "pdb:1LEN",
      "1LEN · 1,8 Å"
     ],
     [
      "Lektin CEL-I, N-asetil-D-galaktosamin-spesifik C-tip",
      "pdb:1WMZ",
      "1WMZ · 1,7 Å"
     ],
     [
      "Lektin II",
      "pdb:1KJ1",
      "1KJ1 · 2,2 Å"
     ],
     [
      "Lektin α zinciri",
      "pdb:3RRD",
      "3RRD · 2,5 Å"
     ],
     [
      "Lentil lektin",
      "pdb:1LES",
      "1LES · 1,9 Å"
     ],
     [
      "Lentil lektin (β zinciri)",
      "pdb:2LAL",
      "2LAL · 1,8 Å"
     ],
     [
      "Makrofag manoz reseptörü 1",
      "pdb:7JUG",
      "7JUG · 1,4 Å"
     ],
     [
      "Manoz-bağlayıcı protein-a",
      "pdb:1BCH",
      "1BCH · 2,0 Å"
     ],
     [
      "Miksed-kiraliti fukosilated peptid FHP8",
      "pdb:8ANO",
      "8ANO · 1,3 Å"
     ],
     [
      "Parçası bisikl",
      "pdb:5NGQ",
      "5NGQ · 1,2 Å"
     ],
     [
      "Parçası ligand",
      "pdb:5NF0",
      "5NF0 · 1,3 Å"
     ],
     [
      "Protein (lektin)",
      "pdb:1BQP",
      "1BQP · 2,1 Å"
     ],
     [
      "Protein (pea lektin)",
      "pdb:2BQP",
      "2BQP · 1,9 Å"
     ],
     [
      "Protein rsk3288",
      "pdb:2CHH",
      "2CHH · 1,0 Å"
     ],
     [
      "Sb12",
      "pdb:6Q77",
      "6Q77 · 2,0 Å"
     ],
     [
      "Sb15",
      "pdb:6Q8D",
      "6Q8D · 1,6 Å"
     ],
     [
      "Sbd6",
      "pdb:6S5R",
      "6S5R · 2,1 Å"
     ],
     [
      "Sbl1",
      "pdb:6S7G",
      "6S7G · 1,8 Å"
     ],
     [
      "Sbl2",
      "pdb:6S5P",
      "6S5P · 1,5 Å"
     ],
     [
      "Sentrolobyum tomentosum lektin",
      "pdb:5EYY",
      "5EYY · 1,9 Å"
     ],
     [
      "Sid-trp-trd-lis-lid-lis-lid-lis-trd-trp-sid",
      "pdb:5NES",
      "5NES · 1,6 Å"
     ],
     [
      "C-Tip lektin alanı famili 10 member A",
      "pdb:6PY1",
      "6PY1 · 1,7 Å"
     ],
     [
      "C-Tip lektin alanı famili 4 member K",
      "pdb:3P7G",
      "3P7G · 1,5 Å"
     ]
    ]
   },
   {
    "title": "Floresan proteinler",
    "items": [
     [
      "Blue fluoresent protein",
      "pdb:1BFP",
      "1BFP · 2,1 Å"
     ],
     [
      "Far-red fluoresent protein eqfp650",
      "pdb:4EDO",
      "4EDO · 1,8 Å"
     ],
     [
      "Fast fluoresent timer fast-FT",
      "pdb:3LF3",
      "3LF3 · 1,1 Å"
     ],
     [
      "Fluoresent protein",
      "pdb:6AA7",
      "6AA7 · 1,8 Å"
     ],
     [
      "Fluoresent protein FP480",
      "pdb:3H1R",
      "3H1R · 2,4 Å"
     ],
     [
      "Fluoresent protein plum",
      "pdb:2QLG",
      "2QLG · 1,8 Å"
     ],
     [
      "Fluoresent timer prekursor blue102",
      "pdb:3LF4",
      "3LF4 · 1,8 Å"
     ],
     [
      "GFP-Lik fluoresent kromoprotein amfp486",
      "pdb:2A46",
      "2A46 · 1,6 Å"
     ],
     [
      "GFP-Lik fluoresent kromoprotein FP506",
      "pdb:2PXS",
      "2PXS · 2,2 Å"
     ],
     [
      "GFP-Lik fluoresent kromoprotein FP538",
      "pdb:5Y8R",
      "5Y8R · 2,3 Å"
     ],
     [
      "GFP-Lik fluoresent kromoprotein kfp484",
      "pdb:2OTB",
      "2OTB · 1,8 Å"
     ],
     [
      "GFP-Lik non-fluoresent kromoprotein",
      "pdb:3VK1",
      "3VK1 · 2,2 Å"
     ],
     [
      "GFP-Lik non-fluoresent kromoprotein FP595 zinciri 2",
      "pdb:2A52",
      "2A52 · 1,7 Å"
     ],
     [
      "Green fluoresent protein",
      "pdb:1C4F",
      "1C4F · 2,3 Å"
     ],
     [
      "Green fluoresent protein variant #7, kgfp 7",
      "pdb:8U22",
      "8U22 · 1,8 Å"
     ],
     [
      "Green fluoresent protein variant E6, kgfp E6",
      "pdb:8U21",
      "8U21 · 2,0 Å"
     ],
     [
      "Green fluoresent protein,green fluoresent protein",
      "pdb:6B7T",
      "6B7T · 1,9 Å"
     ],
     [
      "İelov fluoresent protein",
      "pdb:1YFP",
      "1YFP · 2,5 Å"
     ],
     [
      "Larg stokes şift fluoresent protein",
      "pdb:3IR8",
      "3IR8 · 1,6 Å"
     ],
     [
      "Mkalama1",
      "pdb:4ORN",
      "4ORN · 1,7 Å"
     ],
     [
      "Monomerik azami green",
      "pdb:3ADF",
      "3ADF · 2,2 Å"
     ],
     [
      "Protein (green fluoresent protein)",
      "pdb:1EMG",
      "1EMG · 2,0 Å"
     ],
     [
      "Psmorang",
      "pdb:4Q7T",
      "4Q7T · 1,9 Å"
     ],
     [
      "Red fluoresent protein drfp583",
      "pdb:7ZCT",
      "7ZCT · 1,3 Å"
     ],
     [
      "Red fluoresent protein eqfp578",
      "pdb:3PJ5",
      "3PJ5 · 1,6 Å"
     ],
     [
      "Red fluoresent protein eqfp611",
      "pdb:3E5T",
      "3E5T · 1,1 Å"
     ],
     [
      "Reversibli fotosvitkabl red fluoresent protein rstagrfp",
      "pdb:4KPI",
      "4KPI · 1,6 Å"
     ],
     [
      "Rsgreen0.7",
      "pdb:4XOV",
      "4XOV · 1,2 Å"
     ],
     [
      "Serulean green fluoresent protein",
      "pdb:2Q57",
      "2Q57 · 2,0 Å"
     ],
     [
      "SIGF1-GFP fusion protein",
      "pdb:1RRX",
      "1RRX · 2,1 Å"
     ],
     [
      "Superfolder green fluoresent protein",
      "pdb:6DQ0",
      "6DQ0 · 2,0 Å"
     ],
     [
      "Vaskfp_f2",
      "pdb:5DQM",
      "5DQM · 1,3 Å"
     ],
     [
      "Vunen-nonfunktional GFP fusion protein",
      "pdb:1RMO",
      "1RMO · 1,8 Å"
     ]
    ]
   },
   {
    "title": "Bağışıklık sistemi proteinleri",
    "items": [
     [
      "CLIP peptid",
      "pdb:1MUJ",
      "1MUJ · 2,1 Å"
     ],
     [
      "Dubl sitrulinated vasoaktiv intestinal polipeptid reseptörü",
      "pdb:3HCV",
      "3HCV · 1,9 Å"
     ],
     [
      "EBV peptid EPLPQGQLTAY",
      "pdb:2NW3",
      "2NW3 · 1,7 Å"
     ],
     [
      "EBV-Peptid LPEPLPQGQLTAY",
      "pdb:1ZHK",
      "1ZHK · 1,6 Å"
     ],
     [
      "Glukagon reseptörü peptid",
      "pdb:3CZF",
      "3CZF · 1,2 Å"
     ],
     [
      "HLA klas I histokompatibiliti antigen, B-27 α zinciri",
      "pdb:3B6S",
      "3B6S · 1,8 Å"
     ],
     [
      "Hla klas ii histokompatibiliti antigen γ zinciri",
      "pdb:4AEN",
      "4AEN · 2,2 Å"
     ],
     [
      "İnterlökin 28 reseptörü, α (interferon, lambda reseptörü)",
      "pdb:3OG4",
      "3OG4 · 2,2 Å"
     ],
     [
      "İnterlökin-10",
      "pdb:9WEN",
      "9WEN · 2,3 Å"
     ],
     [
      "Kiler sel imunoglobulin-lik reseptörü 3DL1",
      "pdb:3WUW",
      "3WUW · 2,0 Å"
     ],
     [
      "LL37_sit91",
      "pdb:6BIX",
      "6BIX · 2,2 Å"
     ],
     [
      "Lökosit imunoglobulin-lik reseptörü 1",
      "pdb:1UGN",
      "1UGN · 1,8 Å"
     ],
     [
      "Lökosit imunoglobulin-lik reseptörü subfamili A member 5 izoform 1",
      "pdb:2D3V",
      "2D3V · 1,9 Å"
     ],
     [
      "Lökosit imunoglobulin-lik reseptörü subfamili B member 2",
      "pdb:2DYP",
      "2DYP · 2,5 Å"
     ],
     [
      "Lökosit imunoglobulin-lik reseptörü subfamili B member 2 prekursor",
      "pdb:2GW5",
      "2GW5 · 1,8 Å"
     ],
     [
      "Lökosit imunoglobulin-lik reseptörü-1",
      "pdb:1G0X",
      "1G0X · 2,1 Å"
     ],
     [
      "MHC klas I antigen (parçası)",
      "pdb:3DTX",
      "3DTX · 2,1 Å"
     ],
     [
      "β-2 Mikroglobulin",
      "pdb:3ILP",
      "3ILP · 1,9 Å"
     ],
     [
      "B(2)-Mikroglobulin",
      "pdb:2FIK",
      "2FIK · 1,8 Å"
     ],
     [
      "Natural kiler sel reseptörü 2B4",
      "pdb:2PTU",
      "2PTU · 2,4 Å"
     ],
     [
      "Noamer peptid: LEU-THR-VAL-GLN-VAL-ALA-ARG-VAL-TRP",
      "pdb:5VWD",
      "5VWD · 1,8 Å"
     ],
     [
      "Nonamer peptid: LEU-THR-VAL-GLN-VAL-ALA-ARG-VAL-TRP",
      "pdb:5VUE",
      "5VUE · 1,8 Å"
     ],
     [
      "Nonamer peptid: LEU-THR-VAL-GLN-VAL-ALA-ARG-VAL-TYR",
      "pdb:5VWF",
      "5VWF · 1,8 Å"
     ],
     [
      "Nonamerik peptid serin/treonin-protein kinaz D2",
      "pdb:3BGM",
      "3BGM · 1,6 Å"
     ],
     [
      "NP338 peptid",
      "pdb:6MTL",
      "6MTL · 1,4 Å"
     ],
     [
      "Peptid derived VASOACTIVE INTESTINAL POLYPEPTIDE reseptörü 1 (pvipr)",
      "pdb:5DEG",
      "5DEG · 1,8 Å"
     ],
     [
      "Peptid derived VASOACTIVE INTESTINAL POLYPEPTIDE reseptörü 1 (pvipr)",
      "pdb:5DEF",
      "5DEF · 1,6 Å"
     ],
     [
      "Platelet faktörü 4",
      "pdb:1F9S",
      "1F9S · 2,4 Å"
     ],
     [
      "Serin/treonin-protein kinaz D2",
      "pdb:4NNY",
      "4NNY · 1,9 Å"
     ],
     [
      "T sel surfaz glikoprotein kd4",
      "pdb:1CDH",
      "1CDH · 2,3 Å"
     ],
     [
      "Tol-lik reseptörü 9",
      "pdb:9L48",
      "9L48 · 1,9 Å"
     ],
     [
      "Vasoaktiv intestinal polipeptid reseptörü",
      "pdb:1OF2",
      "1OF2 · 2,2 Å"
     ],
     [
      "Vasoaktiv intestinal polipeptid reseptörü 1",
      "pdb:3B3I",
      "3B3I · 1,9 Å"
     ]
    ]
   },
   {
    "title": "Hormonlar ve büyüme faktörleri",
    "items": [
     [
      "Bon morfogenetik protein 6",
      "pdb:2R53",
      "2R53 · 2,1 Å"
     ],
     [
      "CCN famili member 3",
      "pdb:6RK1",
      "6RK1 · 1,6 Å"
     ],
     [
      "COUP transkription faktörü 2",
      "pdb:3CJW",
      "3CJW · 1,5 Å"
     ],
     [
      "5'-D(*kp*kp*ap*gp*ap*ap*kp*ap*tp*kp*gp*ap*tp*gp*tp*tp*kp*tp*g)-3'",
      "pdb:1R4O",
      "1R4O · 2,5 Å"
     ],
     [
      "Dna (5'-d(*ap*ap*gp*ap*ap*kp*ap*tp*tp*tp*tp*gp*tp*kp*kp*g)-3')",
      "pdb:3G9M",
      "3G9M · 1,6 Å"
     ],
     [
      "Dna (5'-d(*kp*kp*ap*gp*ap*ap*kp*ap*ap*ap*ap*tp*gp*tp*tp*kp*tp*g)-3')",
      "pdb:3G9J",
      "3G9J · 2,3 Å"
     ],
     [
      "Dna (5'-d(*kp*kp*ap*gp*ap*ap*kp*ap*gp*gp*gp*tp*gp*tp*tp*kp*tp*g)-3')",
      "pdb:3G6R",
      "3G6R · 2,3 Å"
     ],
     [
      "Dna (5'-d(*kp*kp*ap*gp*ap*ap*kp*ap*kp*kp*kp*tp*gp*tp*tp*kp*tp*g)-3')",
      "pdb:3G6P",
      "3G6P · 2,0 Å"
     ],
     [
      "Fibroblast grovt faktörü 23",
      "pdb:2P39",
      "2P39 · 1,5 Å"
     ],
     [
      "Folistatin",
      "pdb:1LR8",
      "1LR8 · 2,1 Å"
     ],
     [
      "GDNF famili reseptörü α-lik",
      "pdb:5VZ4",
      "5VZ4 · 2,2 Å"
     ],
     [
      "Grovt faktörü reseptörü-bund protein 10",
      "pdb:1NRV",
      "1NRV · 1,6 Å"
     ],
     [
      "Grovt hormon",
      "pdb:1HWG",
      "1HWG · 2,5 Å"
     ],
     [
      "Grovt hormon reseptörü",
      "pdb:1AXI",
      "1AXI · 2,1 Å"
     ],
     [
      "Grovt hormon-releasing hormon reseptörü",
      "pdb:2XDG",
      "2XDG · 1,9 Å"
     ],
     [
      "Grovt/diferentiation faktörü 15",
      "pdb:5VZ3",
      "5VZ3 · 2,0 Å"
     ],
     [
      "Grovt/diferentiation faktörü 8",
      "pdb:5JI1",
      "5JI1 · 2,3 Å"
     ],
     [
      "Hepatosit nuklear faktörü 4-α, DNA bağlayıcı alanı",
      "pdb:3CBB",
      "3CBB · 2,0 Å"
     ],
     [
      "İnsan grovt hormon",
      "pdb:1HUW",
      "1HUW · 2,0 Å"
     ],
     [
      "İnsulin reseptörü substrat 1",
      "pdb:1K3A",
      "1K3A · 2,1 Å"
     ],
     [
      "İnsulin-lik grovt faktörü 1 reseptörü",
      "pdb:3I81",
      "3I81 · 2,1 Å"
     ],
     [
      "İnsulin-lik grovt faktörü bağlayıcı protein 1",
      "pdb:1ZT3",
      "1ZT3 · 1,8 Å"
     ],
     [
      "İnsulin-lik grovt faktörü I reseptörü protein",
      "pdb:1P4O",
      "1P4O · 1,5 Å"
     ],
     [
      "Korionik somatomamotropin hormon",
      "pdb:1Z7C",
      "1Z7C · 2,0 Å"
     ],
     [
      "Non-reseptörü tirozin-protein kinaz TYK2 aktivation loop peptid",
      "pdb:8EXN",
      "8EXN · 2,2 Å"
     ],
     [
      "Nuklear reseptörü subfamili 4imunitigrup A member 1",
      "pdb:9V5K",
      "9V5K · 2,4 Å"
     ],
     [
      "Pargama koaktivator-1a (PGC-1a)",
      "pdb:3FS1",
      "3FS1 · 2,2 Å"
     ],
     [
      "Peptid pdgfr-1009",
      "pdb:1AYA",
      "1AYA · 2,0 Å"
     ],
     [
      "Peptid pdgfr-740",
      "pdb:1AYC",
      "1AYC · 2,3 Å"
     ],
     [
      "Protein NOV homolog",
      "pdb:5NB8",
      "5NB8 · 2,1 Å"
     ],
     [
      "Protein tirozin fosfataz 1b",
      "pdb:1PTV",
      "1PTV · 2,3 Å"
     ],
     [
      "Protein-tirozin fosfataz sip (n-terminal ş2 alanı)",
      "pdb:1AYD",
      "1AYD · 2,2 Å"
     ],
     [
      "Stem sel faktörü",
      "pdb:1SCF",
      "1SCF · 2,2 Å"
     ]
    ]
   },
   {
    "title": "Metaloproteinler",
    "items": [
     [
      "Superoksid dismutaz [ku-zn]",
      "pdb:2Z7U",
      "2Z7U · 2,1 Å"
     ]
    ]
   },
   {
    "title": "Fotosentez proteinleri",
    "items": [
     [
      "Bakterioklorofil a protein",
      "pdb:3EOJ",
      "3EOJ · 1,3 Å"
     ],
     [
      "C-Fikosiyanin β zinciri",
      "pdb:4Z8K",
      "4Z8K · 2,5 Å"
     ],
     [
      "İkf54",
      "pdb:5M2U",
      "5M2U · 2,2 Å"
     ],
     [
      "İkf54-lik protein",
      "pdb:5M2P",
      "5M2P · 1,3 Å"
     ],
     [
      "Klorofil a-b bağlayıcı protein 2, kloroplastik",
      "pdb:4YZH",
      "4YZH · 2,0 Å"
     ],
     [
      "Magnezyum-kelataz 38 kda alt birimi",
      "pdb:1G8P",
      "1G8P · 2,1 Å"
     ],
     [
      "NADPH-Protoklorofilid oksidoreduktaz",
      "pdb:6RNW",
      "6RNW · 1,9 Å"
     ],
     [
      "Peridinin-klorofil a protein",
      "pdb:2C9E",
      "2C9E · 2,1 Å"
     ],
     [
      "Peridinin-klorofil a-bağlayıcı protein 1, kloroplastik",
      "pdb:3IIS",
      "3IIS · 1,4 Å"
     ],
     [
      "Peridinin-klorofil a-bağlayıcı protein, kloroplastik",
      "pdb:2X1Z",
      "2X1Z · 1,8 Å"
     ],
     [
      "F-pro-lö-asp-lö-ala",
      "pdb:5OJ5",
      "5OJ5 · 1,1 Å"
     ],
     [
      "Protein fukoksantin klorofil a/k protein",
      "pdb:6A2W",
      "6A2W · 1,8 Å"
     ],
     [
      "Protein LHCP TRANSLOCATION DEFECT",
      "pdb:8K48",
      "8K48 · 2,1 Å"
     ],
     [
      "Termosinekokokus elongatus protoklorofilid oksidoreduktaz (POR)",
      "pdb:6RNV",
      "6RNV · 1,3 Å"
     ]
    ]
   },
   {
    "title": "İnhibitörlü enzim kompleksleri",
    "items": [
     [
      "ACE-ARG-MET-ALA-Aldehit",
      "pdb:5F5G",
      "5F5G · 2,3 Å"
     ],
     [
      "Anti-kmabkb1 peptid",
      "pdb:3WMG",
      "3WMG · 2,4 Å"
     ],
     [
      "APH(2'')-İd",
      "pdb:9QNW",
      "9QNW · 2,3 Å"
     ],
     [
      "Dehidroskualen sintaz",
      "pdb:4E9U",
      "4E9U · 2,1 Å"
     ],
     [
      "Dihidrofolat reduktaz",
      "pdb:3QLX",
      "3QLX · 2,2 Å"
     ],
     [
      "7,8-Dihidropteroat sintaz",
      "pdb:3TZF",
      "3TZF · 2,1 Å"
     ],
     [
      "Glutamat rasemaz",
      "pdb:5HJ7",
      "5HJ7 · 2,3 Å"
     ],
     [
      "Hiv-1 proteaz",
      "pdb:4EYR",
      "4EYR · 1,8 Å"
     ],
     [
      "Katepsin B-lik peptidaz (C01 famili)",
      "pdb:3S3Q",
      "3S3Q · 1,8 Å"
     ],
     [
      "Kationik tripsin",
      "pdb:3UQO",
      "3UQO · 1,8 Å"
     ],
     [
      "Kruzipain",
      "pdb:6O2X",
      "6O2X · 1,2 Å"
     ],
     [
      "β-Laktamaz",
      "pdb:4JLF",
      "4JLF · 2,1 Å"
     ],
     [
      "β-Laktamaz inhibitori protein",
      "pdb:7S5S",
      "7S5S · 1,4 Å"
     ],
     [
      "β-Laktamaz OXA-23",
      "pdb:9ZOV",
      "9ZOV · 1,5 Å"
     ],
     [
      "Lrf peptid",
      "pdb:4GZF",
      "4GZF · 2,0 Å"
     ],
     [
      "Mal6",
      "pdb:3WBN",
      "3WBN · 2,5 Å"
     ],
     [
      "Matriks protein 2",
      "pdb:6NV1",
      "6NV1 · 2,5 Å"
     ],
     [
      "Metalo-β-laktamaz tip 2",
      "pdb:8SKP",
      "8SKP · 1,3 Å"
     ],
     [
      "NS3/4A proteaz",
      "pdb:7L7L",
      "7L7L · 1,9 Å"
     ],
     [
      "P1F peptid",
      "pdb:4GYE",
      "4GYE · 2,3 Å"
     ],
     [
      "Peptidik derivativ gurken: ACE-VAL-ARG-MET-ALA-aldehit",
      "pdb:5F5B",
      "5F5B · 2,3 Å"
     ],
     [
      "Peptido-mimetik inhibitörü",
      "pdb:8COY",
      "8COY · 1,5 Å"
     ],
     [
      "Plasmepsin 2",
      "pdb:1W6H",
      "1W6H · 2,2 Å"
     ],
     [
      "Pol poliprotein",
      "pdb:3O9A",
      "3O9A · 1,9 Å"
     ],
     [
      "Proteaz NL4-3",
      "pdb:6OPS",
      "6OPS · 2,1 Å"
     ],
     [
      "Reseptörü-tip tirozin-protein fosfataz β",
      "pdb:2I3U",
      "2I3U · 1,9 Å"
     ],
     [
      "Sistein proteaz",
      "pdb:2P7U",
      "2P7U · 1,6 Å"
     ],
     [
      "Strain CBS138 kromosom J komplet sekuens",
      "pdb:3QLZ",
      "3QLZ · 1,9 Å"
     ],
     [
      "Tiyol:disülfür interkang protein dsba",
      "pdb:6XSP",
      "6XSP · 2,3 Å"
     ],
     [
      "Transtiretin",
      "pdb:6EP1",
      "6EP1 · 1,3 Å"
     ],
     [
      "β-Tripsin",
      "pdb:1GJ6",
      "1GJ6 · 1,5 Å"
     ],
     [
      "Tripsin",
      "pdb:1QL7",
      "1QL7 · 2,1 Å"
     ],
     [
      "UDP-3-O-[3-Hidroksimiristoil] N-asetilglukosamin deasetilaz",
      "pdb:5DRQ",
      "5DRQ · 1,6 Å"
     ]
    ]
   },
   {
    "title": "Bakteri proteinleri",
    "items": [
     [
      "Abz-ALA-THR-THR-PRO-LEU-CYS-GLY-PRO-SER-ARG-ALA-SER-ILE-LEU-SER-GLY",
      "pdb:6XTL",
      "6XTL · 1,8 Å"
     ],
     [
      "Benzoilformat dekarboksilaz",
      "pdb:8XBR",
      "8XBR · 1,9 Å"
     ],
     [
      "Benzoilformat dekarboksilaz-K2",
      "pdb:8XBQ",
      "8XBQ · 2,0 Å"
     ],
     [
      "Enzim i",
      "pdb:1ZYM",
      "1ZYM · 2,5 Å"
     ],
     [
      "Fnh",
      "pdb:6JJS",
      "6JJS · 1,6 Å"
     ],
     [
      "Fosfoenolpiruvat-protein fosfotransferaz",
      "pdb:6V9K",
      "6V9K · 1,9 Å"
     ],
     [
      "Fosfoenolpiruvat-protein kinaz (pts sistem ei komponent bakteria)",
      "pdb:2XZ7",
      "2XZ7 · 1,8 Å"
     ],
     [
      "Fosfokarier protein hpr",
      "pdb:4XWJ",
      "4XWJ · 2,1 Å"
     ],
     [
      "Glikogen debranking enzim",
      "pdb:2WSK",
      "2WSK · 2,3 Å"
     ],
     [
      "Green fluoresent protein,hsdr",
      "pdb:5J3N",
      "5J3N · 2,5 Å"
     ],
     [
      "Higromisin-B 4-O-kinaz",
      "pdb:3TYK",
      "3TYK · 1,9 Å"
     ],
     [
      "β-Laktamaz CTX-M-14",
      "pdb:8SJ3",
      "8SJ3 · 1,5 Å"
     ],
     [
      "β-Laktamaz TEM",
      "pdb:1ZG4",
      "1ZG4 · 1,6 Å"
     ],
     [
      "Malik enzim",
      "pdb:6W59",
      "6W59 · 1,9 Å"
     ],
     [
      "Mandelat rasemaz / mukonat laktonizing enzim famili protein",
      "pdb:4DXK",
      "4DXK · 1,3 Å"
     ],
     [
      "NAD-Dependent malik enzim",
      "pdb:6AGS",
      "6AGS · 2,3 Å"
     ],
     [
      "NADP-Dependent malik enzim",
      "pdb:9L4N",
      "9L4N · 2,0 Å"
     ],
     [
      "Piokelin biosintesis protein pkd",
      "pdb:7TYB",
      "7TYB · 2,1 Å"
     ],
     [
      "Piruvat-format liaz-aktivating enzim",
      "pdb:3CAN",
      "3CAN · 1,8 Å"
     ],
     [
      "Probabl ubikitin fold modifier konjugating enzim",
      "pdb:3KPA",
      "3KPA · 2,2 Å"
     ],
     [
      "Retro-aldolaz",
      "pdb:3UD6",
      "3UD6 · 2,1 Å"
     ],
     [
      "Spor korteks-litik enzim",
      "pdb:6TCI",
      "6TCI · 1,5 Å"
     ],
     [
      "2-Süksinilbenzoat--koa ligaz",
      "pdb:6NJ0",
      "6NJ0 · 1,8 Å"
     ],
     [
      "Ubikitin-konjugating enzim",
      "pdb:5V0R",
      "5V0R · 1,6 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2",
      "pdb:3E95",
      "3E95 · 2,5 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 1",
      "pdb:1Z3D",
      "1Z3D · 2,5 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 H",
      "pdb:29LO",
      "29LO · 2,2 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 R2",
      "pdb:6NYO",
      "6NYO · 1,5 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2-21 kda",
      "pdb:5NL8",
      "5NL8 · 2,2 Å"
     ],
     [
      "Ubikitin-konjugating enzim e2-25 kda",
      "pdb:2BEP",
      "2BEP · 1,8 Å"
     ],
     [
      "Ubikitin-konjugating enzim variant MMS2",
      "pdb:5OJW",
      "5OJW · 2,0 Å"
     ],
     [
      "Ubikitin-konjugating ligaz MGC351130",
      "pdb:1YRV",
      "1YRV · 2,2 Å"
     ],
     [
      "Ubv.G1.1",
      "pdb:6D68",
      "6D68 · 2,4 Å"
     ]
    ]
   },
   {
    "title": "İnsan enzimleri",
    "items": [
     [
      "Akarboz hidrolaz",
      "pdb:9XC9",
      "9XC9 · 2,4 Å"
     ],
     [
      "α-Amilaz",
      "pdb:2CPU",
      "2CPU · 2,0 Å"
     ],
     [
      "Amilaz",
      "pdb:1SMD",
      "1SMD · 1,6 Å"
     ],
     [
      "α-Amilaz, pankreatik",
      "pdb:1KBB",
      "1KBB · 1,9 Å"
     ],
     [
      "α-Amilaz, salivari",
      "pdb:1JXJ",
      "1JXJ · 2,0 Å"
     ],
     [
      "E-1 enzim",
      "pdb:1ZS9",
      "1ZS9 · 1,7 Å"
     ],
     [
      "C-α-Formiglizin-generating enzim",
      "pdb:1Y1G",
      "1Y1G · 1,7 Å"
     ],
     [
      "Formilglizin-generating enzim",
      "pdb:5SSX",
      "5SSX · 1,0 Å"
     ],
     [
      "Hipotetikal protein LOC92912",
      "pdb:1ZUO",
      "1ZUO · 1,8 Å"
     ],
     [
      "Hipotetikal ubikitin-konjugating enzim LOC55284",
      "pdb:2A7L",
      "2A7L · 1,8 Å"
     ],
     [
      "İnsan pankreatik α-amilaz",
      "pdb:1HNY",
      "1HNY · 1,8 Å"
     ],
     [
      "Karbonik anhidraz i",
      "pdb:1HCB",
      "1HCB · 1,6 Å"
     ],
     [
      "Ktpsr",
      "pdb:2HI8",
      "2HI8 · 1,6 Å"
     ],
     [
      "α-2-Makroglobulin",
      "pdb:2P9R",
      "2P9R · 2,3 Å"
     ],
     [
      "Maltodekstrin glukosidaz",
      "pdb:9VYZ",
      "9VYZ · 2,2 Å"
     ],
     [
      "Mob1A",
      "pdb:1PI1",
      "1PI1 · 2,0 Å"
     ],
     [
      "Pankreatik sekretori tripsin inhibitörü (kazal tip) variant 3",
      "pdb:1HPT",
      "1HPT · 2,3 Å"
     ],
     [
      "Pankreatik α-amilaz",
      "pdb:3IJ9",
      "3IJ9 · 1,9 Å"
     ],
     [
      "Sis-tr-pro-ser-arg",
      "pdb:31DC",
      "31DC · 2,3 Å"
     ],
     [
      "SUMO-Aktivating enzim alt birimi 1, N-terminali prosesed",
      "pdb:8VY5",
      "8VY5 · 2,0 Å"
     ],
     [
      "Sülfataz modifiing faktörü 2",
      "pdb:1Y4J",
      "1Y4J · 1,9 Å"
     ],
     [
      "Sülfataz-modifiing faktörü 1",
      "pdb:2HIB",
      "2HIB · 2,0 Å"
     ],
     [
      "Ubikitin-konjugating enzim e2 d1",
      "pdb:2C4P",
      "2C4P · 2,4 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 D2",
      "pdb:3TGD",
      "3TGD · 1,8 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 E1",
      "pdb:3BZH",
      "3BZH · 1,6 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 G1",
      "pdb:2AWF",
      "2AWF · 2,1 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 R1",
      "pdb:3RZ3",
      "3RZ3 · 2,3 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2 variant 3",
      "pdb:3DL2",
      "3DL2 · 2,1 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2-32 kda komplementing",
      "pdb:2OB4",
      "2OB4 · 2,4 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2, J2",
      "pdb:2F4W",
      "2F4W · 2,0 Å"
     ],
     [
      "Ubikitin-konjugating enzim E2E2",
      "pdb:1Y6L",
      "1Y6L · 1,9 Å"
     ],
     [
      "Ubikitin-konjugating enzim, olası",
      "pdb:2ONU",
      "2ONU · 2,4 Å"
     ],
     [
      "Ubikitin-lik modifier-aktivating enzim 5",
      "pdb:3GUC",
      "3GUC · 2,3 Å"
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
