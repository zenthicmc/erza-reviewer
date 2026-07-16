import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const sourceDir = join(process.cwd(), "src", "sources");
const rowPattern = /^\|\s*\d+\s*\|\s*([^|]+?)\s*\|\s*\[[^\]]+\]\((https?:\/\/[^)]+)\)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/;
const academicDomains = new Set([
  "pubmed.ncbi.nlm.nih.gov", "crossref.org", "nature.com", "science.org",
  "sciencedirect.com", "springer.com", "tandfonline.com", "researchgate.net",
  "academia.edu", "jstor.org", "arxiv.org",
]);
const unavailableDomains = new Set([
  "solopos.com",
  "bandung.pikiran-rakyat.com",
  "ambonekspres.fajar.co.id",
  "afp.com",
  "opendata.dpr.go.id",
  "formappi.org",
]);

function domainOf(url) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

function parseFile(file) {
  const rows = [];
  for (const line of readFileSync(join(sourceDir, file), "utf8").split(/\r?\n/)) {
    const match = line.match(rowPattern);
    if (!match) continue;
    rows.push({
      name: match[1].trim(),
      domain: domainOf(match[2]),
      category: match[3].trim(),
      description: match[4].trim(),
      file,
    });
  }
  return rows;
}

function isAcademic(row) {
  return academicDomains.has(row.domain)
    || /literatur ilmiah|publikasi ilmiah|jurnal akademik|metadata ilmiah|repositori ilmiah/i
      .test(`${row.category} ${row.description}`);
}

function unique(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    if (
      !row.domain
      || seen.has(row.domain)
      || isAcademic(row)
      || unavailableDomains.has(row.domain)
    ) return false;
    seen.add(row.domain);
    return true;
  });
}

const extraNewsSpec = `
ANTARA News|antaranews.com|Indonesia
Kompas.com|kompas.com|Indonesia
Tempo.co|tempo.co|Indonesia
CNN Indonesia|cnnindonesia.com|Indonesia
detikcom|detik.com|Indonesia
Liputan6|liputan6.com|Indonesia
Tirto|tirto.id|Indonesia
Kumparan|kumparan.com|Indonesia
Republika|republika.co.id|Indonesia
Media Indonesia|mediaindonesia.com|Indonesia
The Jakarta Post|thejakartapost.com|Indonesia
Okezone|okezone.com|Indonesia
SINDOnews|sindonews.com|Indonesia
iNews|inews.id|Indonesia
Suara.com|suara.com|Indonesia
VIVA|viva.co.id|Indonesia
Medcom|medcom.id|Indonesia
Merdeka.com|merdeka.com|Indonesia
JPNN|jpnn.com|Indonesia
BeritaSatu|beritasatu.com|Indonesia
tvOneNews|tvonenews.com|Indonesia
MetroTV News|metrotvnews.com|Indonesia
VOI|voi.id|Indonesia
RMOL|rmol.id|Indonesia
Akurat|akurat.co|Indonesia
RRI|rri.co.id|Indonesia
Pikiran Rakyat|pikiran-rakyat.com|Indonesia
Tribunnews|tribunnews.com|Indonesia
Warta Ekonomi|wartaekonomi.co.id|Indonesia
Hukumonline|hukumonline.com|Indonesia
Project Multatuli|projectmultatuli.org|Indonesia
Mongabay Indonesia|mongabay.co.id|Indonesia
Narasi|narasi.tv|Indonesia
Asumsi|asumsi.co|Indonesia
KBR|kbr.id|Indonesia
Validnews|validnews.id|Indonesia
Alinea|alinea.id|Indonesia
IndoProgress|indoprogress.com|Indonesia
InfoPublik|infopublik.id|Indonesia
NU Online|nu.or.id|Indonesia
Times Indonesia|timesindonesia.co.id|Indonesia
Disway|disway.id|Indonesia
Kabar24|kabar24.bisnis.com|Indonesia
Solopos|solopos.com|Jawa Tengah
Harian Jogja|harianjogja.com|Yogyakarta
KR Jogja|krjogja.com|Yogyakarta
Suara Merdeka|suaramerdeka.com|Jawa Tengah
MuriaNews|murianews.com|Jawa Tengah
Jateng Pos|jatengpos.co.id|Jawa Tengah
Radar Semarang|radarsemarang.jawapos.com|Jawa Tengah
Radar Solo|radarsolo.jawapos.com|Jawa Tengah
Radar Kudus|radarkudus.jawapos.com|Jawa Tengah
Radar Jogja|radarjogja.jawapos.com|Yogyakarta
Jawa Pos|jawapos.com|Jawa Timur
Surya|surya.co.id|Jawa Timur
BeritaJatim|beritajatim.com|Jawa Timur
JatimTimes|jatimtimes.com|Jawa Timur
Radar Surabaya|radarsurabaya.jawapos.com|Jawa Timur
Radar Malang|radarmalang.jawapos.com|Jawa Timur
Radar Kediri|radarkediri.jawapos.com|Jawa Timur
Radar Madura|radarmadura.jawapos.com|Jawa Timur
Bhirawa|harianbhirawa.co.id|Jawa Timur
Duta|duta.co|Jawa Timur
Pikiran Rakyat Bandung|bandung.pikiran-rakyat.com|Jawa Barat
Ayo Bandung|ayobandung.com|Jawa Barat
Bandung Bergerak|bandungbergerak.id|Jawa Barat
Galamedia|galamedia.pikiran-rakyat.com|Jawa Barat
Kabar Priangan|kabarpriangan.pikiran-rakyat.com|Jawa Barat
Radar Cirebon|radarcirebon.disway.id|Jawa Barat
Radar Bogor|radarbogor.jawapos.com|Jawa Barat
Kabar Banten|kabarbanten.pikiran-rakyat.com|Banten
TangerangNews|tangerangnews.com|Banten
BantenNews|bantennews.co.id|Banten
Lampung Post|lampost.co|Lampung
Radar Lampung|radarlampung.disway.id|Lampung
Sriwijaya Post|palembang.tribunnews.com|Sumatra Selatan
Sumeks|sumeks.disway.id|Sumatra Selatan
Jambi Ekspres|jambiekspres.disway.id|Jambi
Bengkulu Ekspress|bengkuluekspress.disway.id|Bengkulu
Riau Pos|riaupos.jawapos.com|Riau
GoRiau|goriau.com|Riau
Batam Pos|batampos.jawapos.com|Kepulauan Riau
Serambi Indonesia|aceh.tribunnews.com|Aceh
Waspada|waspada.id|Sumatra Utara
Analisa Daily|analisadaily.com|Sumatra Utara
Sumut Pos|sumutpos.jawapos.com|Sumatra Utara
Padang Ekspres|padek.jawapos.com|Sumatra Barat
Pontianak Post|pontianakpost.jawapos.com|Kalimantan Barat
Kaltim Post|kaltimpost.jawapos.com|Kalimantan Timur
Tribun Kaltim|kaltim.tribunnews.com|Kalimantan Timur
Kalteng Pos|kaltengpos.jawapos.com|Kalimantan Tengah
Banjarmasin Post|banjarmasin.tribunnews.com|Kalimantan Selatan
Radar Banjarmasin|radarbanjarmasin.jawapos.com|Kalimantan Selatan
Bali Post|balipost.com|Bali
NusaBali|nusabali.com|Bali
Radar Bali|radarbali.jawapos.com|Bali
Bali Tribune|balitribune.co.id|Bali
Lombok Post|lombokpost.jawapos.com|Nusa Tenggara Barat
Pos Kupang|kupang.tribunnews.com|Nusa Tenggara Timur
Fajar|fajar.co.id|Sulawesi Selatan
Tribun Timur|makassar.tribunnews.com|Sulawesi Selatan
Rakyat Sulsel|rakyatsulsel.fajar.co.id|Sulawesi Selatan
Kabar Makassar|kabarmakassar.com|Sulawesi Selatan
Manado Post|manadopost.jawapos.com|Sulawesi Utara
BeritaManado|beritamanado.com|Sulawesi Utara
Gorontalo Post|gorontalopost.jawapos.com|Gorontalo
Kendari Pos|kendaripos.fajar.co.id|Sulawesi Tenggara
Ambon Ekspres|ambonekspres.fajar.co.id|Maluku
Siwalima|siwalimanews.com|Maluku
Cenderawasih Pos|cenderawasihpos.jawapos.com|Papua
Jubi|jubi.id|Papua
Suara Papua|suarapapua.com|Papua
Reuters|reuters.com|Global
Associated Press|apnews.com|Global
Agence France-Presse|afp.com|Global
BBC News|bbc.com|Global
Al Jazeera|aljazeera.com|Global
Deutsche Welle|dw.com|Global
France 24|france24.com|Global
Euronews|euronews.com|Eropa
Anadolu Agency|aa.com.tr|Global
Xinhua|xinhuanet.com|Tiongkok
Kyodo News|kyodonews.net|Jepang
Yonhap News|yna.co.kr|Korea Selatan
EFE|efe.com|Spanyol
UPI|upi.com|Amerika Serikat
Bernama|bernama.com|Malaysia
Channel News Asia|channelnewsasia.com|Asia
NHK World|www3.nhk.or.jp|Jepang
The New York Times|nytimes.com|Amerika Serikat
The Washington Post|washingtonpost.com|Amerika Serikat
USA Today|usatoday.com|Amerika Serikat
Los Angeles Times|latimes.com|Amerika Serikat
Chicago Tribune|chicagotribune.com|Amerika Serikat
The Boston Globe|bostonglobe.com|Amerika Serikat
San Francisco Chronicle|sfchronicle.com|Amerika Serikat
The Seattle Times|seattletimes.com|Amerika Serikat
The Dallas Morning News|dallasnews.com|Amerika Serikat
Miami Herald|miamiherald.com|Amerika Serikat
The Philadelphia Inquirer|inquirer.com|Amerika Serikat
The Hill|thehill.com|Amerika Serikat
Axios|axios.com|Amerika Serikat
CNN|cnn.com|Amerika Serikat
NBC News|nbcnews.com|Amerika Serikat
ABC News|abcnews.go.com|Amerika Serikat
CBS News|cbsnews.com|Amerika Serikat
NPR|npr.org|Amerika Serikat
PBS NewsHour|pbs.org|Amerika Serikat
POLITICO|politico.com|Amerika Serikat
ProPublica|propublica.org|Amerika Serikat
Christian Science Monitor|csmonitor.com|Amerika Serikat
Newsweek|newsweek.com|Amerika Serikat
TIME|time.com|Amerika Serikat
The Atlantic|theatlantic.com|Amerika Serikat
Slate|slate.com|Amerika Serikat
Vox|vox.com|Amerika Serikat
HuffPost|huffpost.com|Amerika Serikat
The Daily Beast|thedailybeast.com|Amerika Serikat
New York Post|nypost.com|Amerika Serikat
Fortune|fortune.com|Bisnis Global
Forbes|forbes.com|Bisnis Global
Business Insider|businessinsider.com|Bisnis Global
MarketWatch|marketwatch.com|Bisnis Global
Quartz|qz.com|Bisnis Global
Semafor|semafor.com|Global
The Intercept|theintercept.com|Amerika Serikat
Mother Jones|motherjones.com|Amerika Serikat
CBC News|cbc.ca|Kanada
CTV News|ctvnews.ca|Kanada
Global News Canada|globalnews.ca|Kanada
The Globe and Mail|theglobeandmail.com|Kanada
National Post|nationalpost.com|Kanada
Toronto Star|thestar.com|Kanada
The Guardian|theguardian.com|Britania Raya
Financial Times|ft.com|Britania Raya
The Telegraph|telegraph.co.uk|Britania Raya
The Independent|independent.co.uk|Britania Raya
Sky News|news.sky.com|Britania Raya
ITV News|itv.com|Britania Raya
Channel 4 News|channel4.com|Britania Raya
Daily Mail|dailymail.co.uk|Britania Raya
Daily Mirror|mirror.co.uk|Britania Raya
Evening Standard|standard.co.uk|Britania Raya
The Economist|economist.com|Global
New Statesman|newstatesman.com|Britania Raya
RTE News|rte.ie|Irlandia
The Irish Times|irishtimes.com|Irlandia
Irish Independent|independent.ie|Irlandia
Le Monde|lemonde.fr|Prancis
Le Figaro|lefigaro.fr|Prancis
Liberation|liberation.fr|Prancis
Franceinfo|franceinfo.fr|Prancis
RFI|rfi.fr|Prancis
Mediapart|mediapart.fr|Prancis
El Pais|elpais.com|Spanyol
El Mundo|elmundo.es|Spanyol
La Vanguardia|lavanguardia.com|Spanyol
RTVE Noticias|rtve.es|Spanyol
Der Spiegel|spiegel.de|Jerman
Die Zeit|zeit.de|Jerman
Frankfurter Allgemeine|faz.net|Jerman
Sueddeutsche Zeitung|sueddeutsche.de|Jerman
Tagesschau|tagesschau.de|Jerman
Handelsblatt|handelsblatt.com|Jerman
ANSA|ansa.it|Italia
Rai News|rainews.it|Italia
Corriere della Sera|corriere.it|Italia
La Repubblica|repubblica.it|Italia
La Stampa|lastampa.it|Italia
Il Sole 24 Ore|ilsole24ore.com|Italia
NOS|nos.nl|Belanda
NRC|nrc.nl|Belanda
VRT NWS|vrt.be|Belgia
RTBF|rtbf.be|Belgia
Le Soir|lesoir.be|Belgia
SWI swissinfo|swissinfo.ch|Swiss
Neue Zuercher Zeitung|nzz.ch|Swiss
ORF|orf.at|Austria
Der Standard|derstandard.at|Austria
DR Nyheder|dr.dk|Denmark
SVT Nyheter|svt.se|Swedia
NRK|nrk.no|Norwegia
Yle News|yle.fi|Finlandia
Dagens Nyheter|dn.se|Swedia
Aftenposten|aftenposten.no|Norwegia
Helsingin Sanomat|hs.fi|Finlandia
Kyiv Independent|kyivindependent.com|Ukraina
Ukrinform|ukrinform.net|Ukraina
Balkan Insight|balkaninsight.com|Eropa Tenggara
The Straits Times|straitstimes.com|Singapura
TODAY Singapore|todayonline.com|Singapura
Mothership|mothership.sg|Singapura
The Star Malaysia|thestar.com.my|Malaysia
Malay Mail|malaymail.com|Malaysia
New Straits Times|nst.com.my|Malaysia
Free Malaysia Today|freemalaysiatoday.com|Malaysia
Malaysiakini|malaysiakini.com|Malaysia
Philippine Daily Inquirer|inquirer.net|Filipina
Philstar|philstar.com|Filipina
Rappler|rappler.com|Filipina
ABS-CBN News|news.abs-cbn.com|Filipina
GMA News|gmanetwork.com|Filipina
Manila Bulletin|mb.com.ph|Filipina
Bangkok Post|bangkokpost.com|Thailand
The Nation Thailand|nationthailand.com|Thailand
Thai PBS World|thaipbsworld.com|Thailand
Khaosod English|khaosodenglish.com|Thailand
VnExpress International|e.vnexpress.net|Vietnam
Vietnam News|vietnamnews.vn|Vietnam
Tuoi Tre News|tuoitrenews.vn|Vietnam
The Phnom Penh Post|phnompenhpost.com|Kamboja
Khmer Times|khmertimeskh.com|Kamboja
The Irrawaddy|irrawaddy.com|Myanmar
Myanmar Now|myanmar-now.org|Myanmar
The Hindu|thehindu.com|India
The Indian Express|indianexpress.com|India
Hindustan Times|hindustantimes.com|India
Times of India|timesofindia.indiatimes.com|India
NDTV|ndtv.com|India
India Today|indiatoday.in|India
Scroll.in|scroll.in|India
ThePrint|theprint.in|India
Mint|livemint.com|India
The Economic Times|economictimes.indiatimes.com|India
Deccan Herald|deccanherald.com|India
Firstpost|firstpost.com|India
Dawn|dawn.com|Pakistan
The Express Tribune|tribune.com.pk|Pakistan
Geo News|geo.tv|Pakistan
The Daily Star|thedailystar.net|Bangladesh
Dhaka Tribune|dhakatribune.com|Bangladesh
Daily Mirror Sri Lanka|dailymirror.lk|Sri Lanka
Kathmandu Post|kathmandupost.com|Nepal
The Japan Times|japantimes.co.jp|Jepang
The Asahi Shimbun|asahi.com|Jepang
The Mainichi|mainichi.jp|Jepang
The Korea Herald|koreaherald.com|Korea Selatan
The Korea Times|koreatimes.co.kr|Korea Selatan
South China Morning Post|scmp.com|Hong Kong
China Daily|chinadaily.com.cn|Tiongkok
Sixth Tone|sixthtone.com|Tiongkok
Caixin Global|caixinglobal.com|Tiongkok
Taipei Times|taipeitimes.com|Taiwan
Focus Taiwan|focustaiwan.tw|Taiwan
Hong Kong Free Press|hongkongfp.com|Hong Kong
ABC News Australia|abc.net.au|Australia
SBS News|sbs.com.au|Australia
Sydney Morning Herald|smh.com.au|Australia
The Australian|theaustralian.com.au|Australia
News.com.au|news.com.au|Australia
Australian Financial Review|afr.com|Australia
RNZ|rnz.co.nz|Selandia Baru
NZ Herald|nzherald.co.nz|Selandia Baru
Stuff New Zealand|stuff.co.nz|Selandia Baru
Arab News|arabnews.com|Timur Tengah
The National|thenationalnews.com|Timur Tengah
Gulf News|gulfnews.com|Timur Tengah
Khaleej Times|khaleejtimes.com|Timur Tengah
The Times of Israel|timesofisrael.com|Timur Tengah
Haaretz|haaretz.com|Timur Tengah
The Jerusalem Post|jpost.com|Timur Tengah
Middle East Eye|middleeasteye.net|Timur Tengah
Al-Monitor|al-monitor.com|Timur Tengah
TRT World|trtworld.com|Turki
Daily Sabah|dailysabah.com|Turki
Africanews|africanews.com|Afrika
AllAfrica|allafrica.com|Afrika
Daily Maverick|dailymaverick.co.za|Afrika Selatan
News24|news24.com|Afrika Selatan
Mail & Guardian|mg.co.za|Afrika Selatan
SABC News|sabcnews.com|Afrika Selatan
The Nation Kenya|nation.africa|Kenya
The Standard Kenya|standardmedia.co.ke|Kenya
Citizen Digital|citizen.digital|Kenya
The EastAfrican|theeastafrican.co.ke|Afrika Timur
Premium Times|premiumtimesng.com|Nigeria
Punch|punchng.com|Nigeria
The Guardian Nigeria|guardian.ng|Nigeria
Channels Television|channelstv.com|Nigeria
Vanguard Nigeria|vanguardngr.com|Nigeria
GhanaWeb|ghanaweb.com|Ghana
Graphic Online|graphic.com.gh|Ghana
Citi Newsroom|citinewsroom.com|Ghana
The New Times Rwanda|newtimes.co.rw|Rwanda
Egypt Independent|egyptindependent.com|Mesir
Morocco World News|moroccoworldnews.com|Maroko
Buenos Aires Times|batimes.com.ar|Argentina
La Nacion Argentina|lanacion.com.ar|Argentina
Clarin|clarin.com|Argentina
Folha de S.Paulo|folha.uol.com.br|Brasil
O Globo|oglobo.globo.com|Brasil
Estadao|estadao.com.br|Brasil
Agencia Brasil|agenciabrasil.ebc.com.br|Brasil
El Tiempo|eltiempo.com|Kolombia
El Espectador|elespectador.com|Kolombia
Semana|semana.com|Kolombia
El Universal Mexico|eluniversal.com.mx|Meksiko
Milenio|milenio.com|Meksiko
La Jornada|jornada.com.mx|Meksiko
Infobae|infobae.com|Amerika Latin
MercoPress|mercopress.com|Amerika Latin
`;

const extraNews = extraNewsSpec.trim().split("\n").map((line) => {
  const [name, domain, region] = line.split("|");
  return {
    name,
    domain: domain.replace(/^www\./, ""),
    category: region === "Indonesia" ? "Portal Berita Indonesia" : `Portal Berita ${region}`,
    description: `Berita, laporan, dan perkembangan terkini dari ${region}.`,
    file: "news.md",
  };
});

const categoryFiles = readdirSync(sourceDir)
  .filter((file) => file.endsWith(".md") && !["global.md", "news.md"].includes(file));
const allCategoryRows = categoryFiles.flatMap(parseFile);
const existingGlobal = parseFile("global.md");

const existingMedia = allCategoryRows.filter((row) =>
  /media|berita|news|blog|magazine|majalah|kantor berita|editorial/i.test(row.category),
);

// General and regional news first; niche media follow as additional coverage.
const newsRows = unique([...extraNews, ...existingMedia]).slice(0, 360);
const politicsBase = allCategoryRows.filter((row) => row.file === "politics.md");
const politicsRows = unique([...politicsBase, ...newsRows]).slice(0, 360);

const websiteRows = allCategoryRows.filter((row) =>
  /media|berita|news|blog|portal|panduan|referensi|direktori|resmi|pemerintah|regulator|data|organisasi|review|ulasan/i
    .test(`${row.category} ${row.description}`),
);
const globalRows = unique([
  ...existingGlobal,
  ...newsRows,
  ...websiteRows,
  ...allCategoryRows,
]).slice(0, 360);

function render(title, intro, notes, rows) {
  const lines = [
    `# ${title}`,
    "",
    intro,
    "",
    ...notes.map((note) => `> ${note}`),
    "",
    "| No. | Sumber | Domain | Kategori | Cakupan Data / Keterangan |",
    "| ---: | --- | --- | --- | --- |",
    ...rows.map((row, index) =>
      `| ${index + 1} | ${row.name} | [${row.domain}](https://${row.domain}/) | ${row.category} | ${row.description} |`,
    ),
    "",
  ];
  return lines.join("\n");
}

writeFileSync(
  join(sourceDir, "news.md"),
  render(
    "Daftar Sumber News",
    "Daftar portal berita, kantor berita, media publik, media regional, media bisnis, dan media niche untuk riset serta verifikasi artikel berita.",
    [
      "Prioritaskan sumber primer dan kantor berita untuk klaim utama. Untuk isu kontroversial, gunakan sekurangnya dua sumber independen dan periksa tanggal publikasi serta pembaruan.",
      "Daftar ini tidak menyatakan bahwa semua penerbit memiliki standar editorial yang sama. Backend tetap harus menilai relevansi bukti dan hanya mengizinkan URL yang benar-benar dikembalikan Tavily.",
    ],
    newsRows,
  ),
);

writeFileSync(
  join(sourceDir, "politics.md"),
  render(
    "Daftar Sumber Niche Politics",
    "Daftar allowlist untuk riset politik, pemerintahan, parlemen, pemilu, partai, hukum, HAM, kebijakan publik, diplomasi, geopolitik, survei, antikorupsi, dan pemeriksaan fakta. Sumber resmi ditempatkan lebih dahulu, diikuti portal berita Indonesia, regional, dan internasional.",
    [
      "Prioritaskan dokumen hukum, penyelenggara pemilu, parlemen, pengadilan, dan pernyataan resmi untuk fakta kelembagaan. Pernyataan pemerintah atau partai membuktikan posisi pihak tersebut, bukan otomatis membuktikan klaimnya benar.",
      "Setiap tuduhan, bantahan, survei, hasil hitung, dan klaim kampanye harus memiliki atribusi serta konteks tanggal. Untuk isu kontroversial, verifikasi silang dengan sekurangnya dua sumber independen.",
    ],
    politicsRows,
  ),
);

writeFileSync(
  join(sourceDir, "global.md"),
  render(
    "Daftar Sumber Global (Fallback)",
    "Daftar ini digunakan hanya ketika pencarian pada allowlist niche tidak mengembalikan hasil. Isinya berfokus pada portal berita, blog editorial, website resmi, situs data, direktori, dan website referensi lintas topik.",
    [
      "Registry global tidak memuat jurnal akademik, indeks jurnal, atau penerbit paper ilmiah. Untuk klaim ilmiah berisiko tinggi, sumber primer tetap perlu dicari melalui alur verifikasi khusus.",
      "Sumber global tidak dicampurkan bila pencarian niche sudah berhasil. URL yang dapat disitasi tetap harus berasal dari respons Tavily untuk klaim yang sedang diperiksa.",
    ],
    globalRows,
  ),
);

console.log(`news.md: ${newsRows.length} domain unik`);
console.log(`politics.md: ${politicsRows.length} domain unik`);
console.log(`global.md: ${globalRows.length} domain unik`);
