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
  const ORDER = ['organik', 'biyokimya', 'dogal', 'ilac', 'makro'];
  lib.sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));
  if (typeof module !== 'undefined' && module.exports) module.exports = { EXT };
})(typeof window !== 'undefined' ? window : globalThis);
