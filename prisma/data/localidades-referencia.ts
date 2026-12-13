export interface LocalidadReferencia {
  nombre: string;
  codigo_postal: number;
  zona: string;
}

export const ZONAS_REFERENCIA = [
  "CABA",
  "Zona Norte",
  "Zona Oeste",
  "Zona Sur",
  "Zona Gran La Plata"
] as const;

export const LOCALIDADES_REFERENCIA: readonly LocalidadReferencia[] = [
  {
    "nombre": "Balvanera",
    "codigo_postal": 1001,
    "zona": "CABA"
  },
  {
    "nombre": "San Nicolás",
    "codigo_postal": 1002,
    "zona": "CABA"
  },
  {
    "nombre": "Monserrat",
    "codigo_postal": 1003,
    "zona": "CABA"
  },
  {
    "nombre": "San Telmo",
    "codigo_postal": 1004,
    "zona": "CABA"
  },
  {
    "nombre": "Constitución",
    "codigo_postal": 1005,
    "zona": "CABA"
  },
  {
    "nombre": "San Cristóbal",
    "codigo_postal": 1006,
    "zona": "CABA"
  },
  {
    "nombre": "Puerto Madero",
    "codigo_postal": 1007,
    "zona": "CABA"
  },
  {
    "nombre": "Retiro",
    "codigo_postal": 1008,
    "zona": "CABA"
  },
  {
    "nombre": "Palermo",
    "codigo_postal": 1009,
    "zona": "CABA"
  },
  {
    "nombre": "Recoleta",
    "codigo_postal": 1010,
    "zona": "CABA"
  },
  {
    "nombre": "Belgrano",
    "codigo_postal": 1011,
    "zona": "CABA"
  },
  {
    "nombre": "Núñez",
    "codigo_postal": 1012,
    "zona": "CABA"
  },
  {
    "nombre": "Colegiales",
    "codigo_postal": 1013,
    "zona": "CABA"
  },
  {
    "nombre": "Saavedra",
    "codigo_postal": 1014,
    "zona": "CABA"
  },
  {
    "nombre": "Almagro",
    "codigo_postal": 1015,
    "zona": "CABA"
  },
  {
    "nombre": "Caballito",
    "codigo_postal": 1016,
    "zona": "CABA"
  },
  {
    "nombre": "Villa Crespo",
    "codigo_postal": 1017,
    "zona": "CABA"
  },
  {
    "nombre": "Boedo",
    "codigo_postal": 1018,
    "zona": "CABA"
  },
  {
    "nombre": "Parque Chacabuco",
    "codigo_postal": 1019,
    "zona": "CABA"
  },
  {
    "nombre": "Flores",
    "codigo_postal": 1020,
    "zona": "CABA"
  },
  {
    "nombre": "Floresta",
    "codigo_postal": 1021,
    "zona": "CABA"
  },
  {
    "nombre": "Villa General Mitre",
    "codigo_postal": 1022,
    "zona": "CABA"
  },
  {
    "nombre": "Villa Santa Rita",
    "codigo_postal": 1023,
    "zona": "CABA"
  },
  {
    "nombre": "Villa del Parque",
    "codigo_postal": 1024,
    "zona": "CABA"
  },
  {
    "nombre": "Villa Devoto",
    "codigo_postal": 1025,
    "zona": "CABA"
  },
  {
    "nombre": "Agronomía",
    "codigo_postal": 1026,
    "zona": "CABA"
  },
  {
    "nombre": "Paternal",
    "codigo_postal": 1027,
    "zona": "CABA"
  },
  {
    "nombre": "La Boca",
    "codigo_postal": 1028,
    "zona": "CABA"
  },
  {
    "nombre": "Barracas",
    "codigo_postal": 1029,
    "zona": "CABA"
  },
  {
    "nombre": "Parque Patricios",
    "codigo_postal": 1030,
    "zona": "CABA"
  },
  {
    "nombre": "Nueva Pompeya",
    "codigo_postal": 1031,
    "zona": "CABA"
  },
  {
    "nombre": "Villa Soldati",
    "codigo_postal": 1032,
    "zona": "CABA"
  },
  {
    "nombre": "Villa Riachuelo",
    "codigo_postal": 1033,
    "zona": "CABA"
  },
  {
    "nombre": "Villa Lugano",
    "codigo_postal": 1034,
    "zona": "CABA"
  },
  {
    "nombre": "Parque Avellaneda",
    "codigo_postal": 1035,
    "zona": "CABA"
  },
  {
    "nombre": "Mataderos",
    "codigo_postal": 1036,
    "zona": "CABA"
  },
  {
    "nombre": "Liniers",
    "codigo_postal": 1037,
    "zona": "CABA"
  },
  {
    "nombre": "Versalles",
    "codigo_postal": 1038,
    "zona": "CABA"
  },
  {
    "nombre": "Monte Castro",
    "codigo_postal": 1039,
    "zona": "CABA"
  },
  {
    "nombre": "Villa Luro",
    "codigo_postal": 1040,
    "zona": "CABA"
  },
  {
    "nombre": "Vicente López",
    "codigo_postal": 1041,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Olivos",
    "codigo_postal": 1042,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Florida",
    "codigo_postal": 1043,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Florida Oeste",
    "codigo_postal": 1044,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Munro",
    "codigo_postal": 1045,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Carapachay",
    "codigo_postal": 1046,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Martelli",
    "codigo_postal": 1047,
    "zona": "Zona Norte"
  },
  {
    "nombre": "La Lucila",
    "codigo_postal": 1048,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Adelina (parte)",
    "codigo_postal": 1049,
    "zona": "Zona Norte"
  },
  {
    "nombre": "San Isidro",
    "codigo_postal": 1050,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Acassuso",
    "codigo_postal": 1051,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Beccar",
    "codigo_postal": 1052,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Boulogne",
    "codigo_postal": 1053,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Martínez",
    "codigo_postal": 1054,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Adelina (parte)",
    "codigo_postal": 1055,
    "zona": "Zona Norte"
  },
  {
    "nombre": "San Fernando",
    "codigo_postal": 1056,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Victoria",
    "codigo_postal": 1057,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Virreyes",
    "codigo_postal": 1058,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Islas (parte rural)",
    "codigo_postal": 1059,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Tigre",
    "codigo_postal": 1060,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Benavídez",
    "codigo_postal": 1061,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Don Torcuato",
    "codigo_postal": 1062,
    "zona": "Zona Norte"
  },
  {
    "nombre": "General Pacheco",
    "codigo_postal": 1063,
    "zona": "Zona Norte"
  },
  {
    "nombre": "El Talar",
    "codigo_postal": 1064,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Troncos del Talar",
    "codigo_postal": 1065,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Rincón de Milberg",
    "codigo_postal": 1066,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Ricardo Rojas",
    "codigo_postal": 1067,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Dique Luján",
    "codigo_postal": 1068,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Belén de Escobar",
    "codigo_postal": 1069,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Garín",
    "codigo_postal": 1070,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Ingeniero Maschwitz",
    "codigo_postal": 1071,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Matheu",
    "codigo_postal": 1072,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Maquinista F. Savio",
    "codigo_postal": 1073,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Loma Verde",
    "codigo_postal": 1074,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Puerto Paraná",
    "codigo_postal": 1075,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Pilar",
    "codigo_postal": 1076,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Del Viso",
    "codigo_postal": 1077,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Fátima",
    "codigo_postal": 1078,
    "zona": "Zona Norte"
  },
  {
    "nombre": "La Lonja",
    "codigo_postal": 1079,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Manzanares",
    "codigo_postal": 1080,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Presidente Derqui",
    "codigo_postal": 1081,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Astolfi",
    "codigo_postal": 1082,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Zelaya",
    "codigo_postal": 1083,
    "zona": "Zona Norte"
  },
  {
    "nombre": "San Martín",
    "codigo_postal": 1084,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Ballester",
    "codigo_postal": 1085,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Maipú",
    "codigo_postal": 1086,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Lynch",
    "codigo_postal": 1087,
    "zona": "Zona Norte"
  },
  {
    "nombre": "San Andrés",
    "codigo_postal": 1088,
    "zona": "Zona Norte"
  },
  {
    "nombre": "José León Suárez",
    "codigo_postal": 1089,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Billinghurst",
    "codigo_postal": 1090,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Loma Hermosa",
    "codigo_postal": 1091,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Caseros",
    "codigo_postal": 1092,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Ciudadela",
    "codigo_postal": 1093,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Sáenz Peña",
    "codigo_postal": 1094,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Santos Lugares",
    "codigo_postal": 1095,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Bosch",
    "codigo_postal": 1096,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Raffo",
    "codigo_postal": 1097,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa Sarmiento (parte)",
    "codigo_postal": 1098,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Ciudad Jardín",
    "codigo_postal": 1099,
    "zona": "Zona Norte"
  },
  {
    "nombre": "José Ingenieros",
    "codigo_postal": 1100,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Pablo Podestá",
    "codigo_postal": 1101,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Grand Bourg",
    "codigo_postal": 1102,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Los Polvorines",
    "codigo_postal": 1103,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Ingeniero Pablo Nogués",
    "codigo_postal": 1104,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Tortuguitas",
    "codigo_postal": 1105,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Villa de Mayo",
    "codigo_postal": 1106,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Ing. Adolfo Sourdeaux",
    "codigo_postal": 1107,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Tierras Altas",
    "codigo_postal": 1108,
    "zona": "Zona Norte"
  },
  {
    "nombre": "San Miguel",
    "codigo_postal": 1109,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Bella Vista",
    "codigo_postal": 1110,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Muñiz",
    "codigo_postal": 1111,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Santa María",
    "codigo_postal": 1112,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Campo de Mayo (parcial)",
    "codigo_postal": 1113,
    "zona": "Zona Norte"
  },
  {
    "nombre": "José C. Paz (parte Norte)",
    "codigo_postal": 1114,
    "zona": "Zona Norte"
  },
  {
    "nombre": "José C. Paz (parte Sur)",
    "codigo_postal": 1115,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Sol y Verde",
    "codigo_postal": 1116,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Frino",
    "codigo_postal": 1117,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Gral. Rodríguez",
    "codigo_postal": 1118,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Las Malvinas",
    "codigo_postal": 1119,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Altamira",
    "codigo_postal": 1120,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Agua de Oro",
    "codigo_postal": 1121,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Baldomero Gigli",
    "codigo_postal": 1122,
    "zona": "Zona Norte"
  },
  {
    "nombre": "Morón",
    "codigo_postal": 1123,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Castelar",
    "codigo_postal": 1124,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Haedo",
    "codigo_postal": 1125,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "El Palomar",
    "codigo_postal": 1126,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Villa Sarmiento (parte)",
    "codigo_postal": 1127,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Hurlingham",
    "codigo_postal": 1128,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Villa Tesei",
    "codigo_postal": 1129,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "William C. Morris",
    "codigo_postal": 1130,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Ituzaingó",
    "codigo_postal": 1131,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Villa Udaondo",
    "codigo_postal": 1132,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Merlo",
    "codigo_postal": 1133,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "San Antonio de Padua",
    "codigo_postal": 1134,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Libertad",
    "codigo_postal": 1135,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Mariano Acosta",
    "codigo_postal": 1136,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Parque San Martín",
    "codigo_postal": 1137,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Pontevedra",
    "codigo_postal": 1138,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Moreno",
    "codigo_postal": 1139,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Paso del Rey",
    "codigo_postal": 1140,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "La Reja",
    "codigo_postal": 1141,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Francisco Álvarez",
    "codigo_postal": 1142,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Cuartel V",
    "codigo_postal": 1143,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Trujui",
    "codigo_postal": 1144,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "San Justo",
    "codigo_postal": 1145,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Ramos Mejía",
    "codigo_postal": 1146,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Lomas del Mirador",
    "codigo_postal": 1147,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Ciudad Evita",
    "codigo_postal": 1148,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Villa Luzuriaga",
    "codigo_postal": 1149,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Tapiales",
    "codigo_postal": 1150,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Aldo Bonzi",
    "codigo_postal": 1151,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Villa Celina",
    "codigo_postal": 1152,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "González Catán",
    "codigo_postal": 1153,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Gregorio de Laferrere",
    "codigo_postal": 1154,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Isidro Casanova",
    "codigo_postal": 1155,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Rafael Castillo",
    "codigo_postal": 1156,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Virrey del Pino",
    "codigo_postal": 1157,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "20 de Junio",
    "codigo_postal": 1158,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Crovara (barrio)",
    "codigo_postal": 1159,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "El Palomar (parte)",
    "codigo_postal": 1160,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Marcos Paz",
    "codigo_postal": 1161,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Elías Romero",
    "codigo_postal": 1162,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Santa Rosa",
    "codigo_postal": 1163,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Lisandro de la Torre",
    "codigo_postal": 1164,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Santa Marta",
    "codigo_postal": 1165,
    "zona": "Zona Oeste"
  },
  {
    "nombre": "Avellaneda",
    "codigo_postal": 1166,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Crucecita",
    "codigo_postal": 1167,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Dock Sud",
    "codigo_postal": 1168,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Gerli (Este)",
    "codigo_postal": 1169,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Piñeyro",
    "codigo_postal": 1170,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Sarandí",
    "codigo_postal": 1171,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa Domínico",
    "codigo_postal": 1172,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Wilde",
    "codigo_postal": 1173,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Lanús (Este/Oeste)",
    "codigo_postal": 1174,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Remedios de Escalada",
    "codigo_postal": 1175,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Monte Chingolo",
    "codigo_postal": 1176,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Valentín Alsina",
    "codigo_postal": 1177,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Gerli (Oeste)",
    "codigo_postal": 1178,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa Caraza",
    "codigo_postal": 1179,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa Fiorito (parte)",
    "codigo_postal": 1180,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Lomas de Zamora",
    "codigo_postal": 1181,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Banfield",
    "codigo_postal": 1182,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Temperley",
    "codigo_postal": 1183,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Llavallol",
    "codigo_postal": 1184,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Turdera",
    "codigo_postal": 1185,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa Centenario",
    "codigo_postal": 1186,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa Fiorito (parte)",
    "codigo_postal": 1187,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Ingeniero Budge",
    "codigo_postal": 1188,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Adrogué",
    "codigo_postal": 1189,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Burzaco",
    "codigo_postal": 1190,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Glew",
    "codigo_postal": 1191,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Longchamps",
    "codigo_postal": 1192,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Malvinas Argentinas",
    "codigo_postal": 1193,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Ministro Rivadavia",
    "codigo_postal": 1194,
    "zona": "Zona Sur"
  },
  {
    "nombre": "José Mármol",
    "codigo_postal": 1195,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Rafael Calzada",
    "codigo_postal": 1196,
    "zona": "Zona Sur"
  },
  {
    "nombre": "San Francisco Solano (parte)",
    "codigo_postal": 1197,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Claypole",
    "codigo_postal": 1198,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Don Orione (barrio)",
    "codigo_postal": 1199,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Barrio San José",
    "codigo_postal": 1200,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Quilmes",
    "codigo_postal": 1201,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Bernal",
    "codigo_postal": 1202,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Ezpeleta",
    "codigo_postal": 1203,
    "zona": "Zona Sur"
  },
  {
    "nombre": "San Francisco Solano (parte)",
    "codigo_postal": 1204,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Don Bosco",
    "codigo_postal": 1205,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa La Florida",
    "codigo_postal": 1206,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Berazategui",
    "codigo_postal": 1207,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Plátanos",
    "codigo_postal": 1208,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Ranelagh",
    "codigo_postal": 1209,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Sourigues",
    "codigo_postal": 1210,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Juan María Gutiérrez",
    "codigo_postal": 1211,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Hudson",
    "codigo_postal": 1212,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Pereyra",
    "codigo_postal": 1213,
    "zona": "Zona Sur"
  },
  {
    "nombre": "El Pato",
    "codigo_postal": 1214,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Cruce Varela",
    "codigo_postal": 1215,
    "zona": "Zona Sur"
  },
  {
    "nombre": "San Juan Bautista",
    "codigo_postal": 1216,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Bosques",
    "codigo_postal": 1217,
    "zona": "Zona Sur"
  },
  {
    "nombre": "E. S. Zeballos",
    "codigo_postal": 1218,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Gdor. Julio A. Costa",
    "codigo_postal": 1219,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Ing. Allan",
    "codigo_postal": 1220,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa Brown",
    "codigo_postal": 1221,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Villa Santa Rosa",
    "codigo_postal": 1222,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Monte Grande",
    "codigo_postal": 1223,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Nueve de Abril",
    "codigo_postal": 1224,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Canning (Este)",
    "codigo_postal": 1225,
    "zona": "Zona Sur"
  },
  {
    "nombre": "El Jagüel",
    "codigo_postal": 1226,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Luis Guillón",
    "codigo_postal": 1227,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Ezeiza",
    "codigo_postal": 1228,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Canning (Oeste)",
    "codigo_postal": 1229,
    "zona": "Zona Sur"
  },
  {
    "nombre": "C. Spegazzini",
    "codigo_postal": 1230,
    "zona": "Zona Sur"
  },
  {
    "nombre": "La Unión",
    "codigo_postal": 1231,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Tristán Suárez",
    "codigo_postal": 1232,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Aeropuerto Ezeiza",
    "codigo_postal": 1233,
    "zona": "Zona Sur"
  },
  {
    "nombre": "San Vicente",
    "codigo_postal": 1234,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Alejandro Korn",
    "codigo_postal": 1235,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Domselaar",
    "codigo_postal": 1236,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Guernica (parte Norte)",
    "codigo_postal": 1237,
    "zona": "Zona Sur"
  },
  {
    "nombre": "Guernica (parte Sur)",
    "codigo_postal": 1238,
    "zona": "Zona Sur"
  },
  {
    "nombre": "La Plata",
    "codigo_postal": 1239,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Tolosa",
    "codigo_postal": 1240,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Ringuelet",
    "codigo_postal": 1241,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Gonnet",
    "codigo_postal": 1242,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "City Bell",
    "codigo_postal": 1243,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Villa Elisa",
    "codigo_postal": 1244,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Los Hornos",
    "codigo_postal": 1245,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "San Carlos",
    "codigo_postal": 1246,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Olmos",
    "codigo_postal": 1247,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Etcheverry",
    "codigo_postal": 1248,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Melchor Romero",
    "codigo_postal": 1249,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Abasto",
    "codigo_postal": 1250,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Arturo Segui",
    "codigo_postal": 1251,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Ensenada",
    "codigo_postal": 1252,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Punta Lara",
    "codigo_postal": 1253,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Dique N° 1",
    "codigo_postal": 1254,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Berisso",
    "codigo_postal": 1255,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "B. Banco Provincia",
    "codigo_postal": 1256,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "El Carmen",
    "codigo_postal": 1257,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Barrio Obrero",
    "codigo_postal": 1258,
    "zona": "Zona Gran La Plata"
  },
  {
    "nombre": "Villa Progreso",
    "codigo_postal": 1259,
    "zona": "Zona Gran La Plata"
  }
];
