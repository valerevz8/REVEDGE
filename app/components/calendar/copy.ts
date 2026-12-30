export type Currency = "USD" | "EUR" | "GBP" | "JPY" | "IDR";
export type Event = { id: string; date: string; timeET: string; title: string; category: "MACRO" | "FED" | "LABOR" | "BANK"; currency: Currency; impact: "HIGH" | "MEDIUM"; source: string; note: string; wib: string; et: string; uk: string; utcMs: number; timed?: boolean };
export type Filter = "ALL" | "HIGH" | "FED" | "MACRO";

const monthID:Record<string,string>={January:"Januari",February:"Februari",March:"Maret",April:"April",May:"Mei",June:"Juni",July:"Juli",August:"Agustus",September:"September",October:"Oktober",November:"November",December:"Desember"};
const titleID:Record<string,string>={
  "JOLTS Job Openings":"Lowongan Kerja JOLTS","Employment Situation / NFP":"Laporan Ketenagakerjaan / NFP","FOMC Meeting — Day 1":"Rapat FOMC — Hari 1","FOMC Decision + Press Conference":"Keputusan FOMC + Konferensi Pers","U.S. Trade Balance":"Neraca Perdagangan AS","ECB Rate Decision":"ECB: Suku Bunga","BoE Rate Decision":"BoE: Suku Bunga","BoJ Rate Decision":"BoJ: Suku Bunga","BI Rate Decision":"BI: Suku Bunga","PCE / Personal Income & Outlays":"PCE / Pendapatan & Pengeluaran Pribadi"
};
const noteID:Record<string,string>={
  "JOLTS Job Openings":"Indikator permintaan tenaga kerja; bisa mengubah ekspektasi suku bunga kalau hasilnya jauh dari perkiraan.",
  "Employment Situation / NFP":"Katalis besar dari pasar tenaga kerja. Waspadai volatilitas USD, yield obligasi, dan crypto di sekitar rilis.",
  "PPI":"Data inflasi dari sisi produsen; pantau USD/yield obligasi lalu reaksi BTC.",
  "CPI":"Katalis inflasi utama. Kejutan lebih tinggi atau lebih rendah bisa dengan cepat mengubah ekspektasi terhadap The Fed.",
  "FOMC Meeting — Day 1":"Rapat kebijakan dimulai. Anggap sesi di sekitarnya sebagai periode dengan risiko lebih tinggi.",
  "FOMC Decision + Press Conference":"Keputusan suku bunga dan konferensi pers. Ini adalah jendela reaksi penting untuk BTC, USD, dan yield obligasi.",
  "U.S. Trade Balance":"Data arus perdagangan; dampaknya ke crypto biasanya sekunder kecuali hasilnya jauh dari ekspektasi.",
  "ECB Rate Decision":"Keputusan suku bunga zona euro, konferensi pers 30 menit setelahnya. Paling menggerakkan EUR/USD dan indeks dolar.",
  "BoE Rate Decision":"Keputusan suku bunga Inggris beserta hasil votingnya. Paling menggerakkan GBP/USD.",
  "BoJ Rate Decision":"Keputusan suku bunga Jepang. Jamnya tidak tetap, biasanya sekitar tengah hari waktu Tokyo. Menggerakkan USD/JPY, kadang ikut menyeret Nasdaq dan BTC.",
  "BI Rate Decision":"Keputusan suku bunga Bank Indonesia, diumumkan setelah rapat selesai. Paling menggerakkan USD/IDR.",
  "PCE / Personal Income & Outlays":"Core PCE adalah indikator inflasi penting yang sensitif terhadap kebijakan The Fed. Pantau USD/yield dulu, lalu breadth BTC."
};
export const copyID={
  risk:"Peta risiko · 35 hari ke depan",cal:"Kalender Event",load:"Memuat jadwal resmi…",events:"event terjadwal",next:"EVENT BERDAMPAK TINGGI BERIKUTNYA",inspect:"Klik tanggal untuk melihat dampaknya ke market",intel:"Intelijen event",none:"Tidak ada event terjadwal",normal:"Tidak ada katalis yang terverifikasi di tanggal ini. Tetap pantau market seperti biasa.",watch:"Yang perlu dipantau",pre:"AKSI SEBELUM EVENT",high:"DAMPAK TINGGI",medium:"DAMPAK SEDANG",legendHigh:"DAMPAK TINGGI · MERAH",legendMed:"WASPADA · KUNING",legendHelp:"Klik tanggal yang ditandai untuk melihat panduan trading.",noPos:"TANPA POSISI",longPos:"LONG TERBUKA",shortPos:"SHORT TERBUKA",wait:"TUNGGU — TRADE REAKSINYA",monitor:"PANTAU",close:"PANTAU DEKAT",previous:"Bulan sebelumnya",current:"Bulan ini",nextMonth:"Bulan berikutnya",final:"Aksi akhir",finalText:"Jangan menebak arah dari headline. Tunggu reaksi harga, lalu ikuti konfirmasi BTC dan breadth."
};

// "CPI — December" → base "CPI" + reference month, so new dates never need new translations.
function splitTitle(title:string):[string,string|null]{const at=title.lastIndexOf(" — ");const month=at>0?title.slice(at+3):"";return monthID[month]?[title.slice(0,at),month]:[title,null]}
export function titleOf(e:Event,id:boolean){if(!id)return e.title;const[base,month]=splitTitle(e.title);return `${titleID[base]??base}${month?` — ${monthID[month]}`:""}`}
export function noteOf(e:Event,id:boolean){return id?(noteID[splitTitle(e.title)[0]]??e.note):e.note}
export function daysUntil(ms:number,id:boolean){const d=ms-Date.now();const day=(t:number)=>Math.floor((t+7*3600000)/86400000);const n=day(ms)-day(Date.now());if(d<=0||n<=0)return id?"HARI INI":"TODAY";return id?`${n} HARI`:n===1?"1 DAY":`${n} DAYS`}
export function keyOf(d:Date){return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,"0")}-${String(d.getUTCDate()).padStart(2,"0")}`}
export function monthTitle(d:Date,id:boolean){return d.toLocaleDateString(id?"id-ID":"en-US",{month:"long",year:"numeric",timeZone:"UTC"})}
const PAIR:Record<string,string>={EUR:"EUR/USD → DXY → XAU",GBP:"GBP/USD → DXY",JPY:"USD/JPY → Nasdaq → BTC",IDR:"USD/IDR"};
export function intel(e:Event,id:boolean){
  if(e.category==="BANK")return id
    ?{watch:PAIR[e.currency],prep:"Kecilkan ukuran posisi di pasangan ini sebelum keputusan. Spread biasanya melebar di menit pertama.",long:"Lindungi posisi yang searah mata uang ini sebelum pengumuman, terutama kalau stop-nya dekat.",short:"Jangan tambah posisi di gerakan pertama; tunggu konferensi pers atau penjelasannya selesai.",action:copyID.wait}
    :{watch:PAIR[e.currency],prep:"Reduce size in this pair before the decision. Spreads usually widen in the first minutes.",long:"Protect positions tied to this currency before the announcement, above all with a close stop.",short:"Do not add on the first move; wait until the press conference or statement is through.",action:"WAIT — TRADE THE REACTION"};
  if(id){
    if(e.category==="FED")return{watch:"USD / yield obligasi → BTC → breadth ETH/SOL",prep:"Kurangi leverage menjelang keputusan. Jangan ambil posisi hanya karena headline.",long:"Kalau sudah long, lindungi posisi dan perketat risiko jika BTC kehilangan range sebelum keputusan.",short:"Kalau sudah short, jangan mengejar flush pertama; jaga risiko di atas level invalidasi.",action:e.impact==="HIGH"?copyID.wait:copyID.monitor};
    if(/CPI|PCE|PPI/.test(e.title))return{watch:"USD / yield obligasi → reaksi BTC → konfirmasi ETH/SOL",prep:"Gerakan pertama bisa sangat cepat. Tandai level sebelum rilis dan jangan entry secara buta.",long:"Lindungi long kalau BTC kehilangan support atau yield melonjak; pertimbangkan mengurangi ukuran posisi sebelum rilis.",short:"Pertahankan short hanya selama BTC benar-benar mengonfirmasi pelemahan; jangan tambah posisi setelah flush panjang.",action:copyID.wait};
    return{watch:"USD / yield obligasi → BTC → ETH/SOL → breadth TOTAL3",prep:"Anggap ini sebagai checkpoint risiko. Tandai level penting, tapi biarkan harga mengonfirmasi hasil event.",long:"Jaga risiko tetap terkontrol; perketat SL setelah struktur harga benar-benar mengonfirmasi arah.",short:"Jangan tambah posisi sampai BTC dan breadth mengonfirmasi kelanjutan gerakan.",action:e.impact==="HIGH"?copyID.close:copyID.monitor};
  }
  if(e.category==="FED")return{watch:"USD / yields → BTC → ETH/SOL breadth",prep:"Reduce leverage before the decision window. Do not pre-position purely on the headline.",long:"If already long: protect the position and tighten risk if BTC loses the pre-event range.",short:"If already short: avoid chasing the first flush; keep risk above the invalidation level.",action:e.impact==="HIGH"?"WAIT — TRADE THE REACTION":"MONITOR"};
  if(/CPI|PCE|PPI/.test(e.title))return{watch:"USD / Treasury yields → BTC reaction → ETH/SOL confirmation",prep:"Expect a fast first move. Have levels marked before the print and avoid blind entries.",long:"Protect longs if BTC loses support or yields spike; consider reducing size before the print.",short:"Hold only while BTC confirms weakness; avoid adding after an extended flush.",action:"WAIT — TRADE THE REACTION"};
  return{watch:"USD / yields → BTC → ETH/SOL → TOTAL3 breadth",prep:"Treat this as a risk checkpoint. Prepare levels, but let price confirm the surprise.",long:"Keep risk controlled; tighten SL only after structure confirms the move.",short:"Do not add size until BTC and breadth confirm continuation.",action:e.impact==="HIGH"?"WATCH CLOSELY":"MONITOR"};
}

/** Short enough for one day of the month on a phone. */
const SHORT: Array<[RegExp, string, string?]> = [[/^CPI/, "CPI"], [/^PPI/, "PPI"], [/NFP/, "NFP"], [/^PCE/, "PCE"], [/^JOLTS/, "JOLTS"], [/Day 1/, "FOMC 1"], [/^FOMC/, "FOMC"], [/Trade Balance/, "Neraca", "Trade"], [/^ECB/, "ECB"], [/^BoE/, "BoE"], [/^BoJ/, "BoJ"], [/^BI/, "BI"]];
export const shortOf = (e: Event, id: boolean) => { const found = SHORT.find(([test]) => test.test(e.title)); return found ? (id ? found[1] : found[2] ?? found[1]) : e.title; };
/** "13 Jan" for a calendar day such as 2027-01-13. */
export const dayName = (date: string, id: boolean, weekday = false) => new Date(`${date}T00:00:00Z`).toLocaleDateString(id ? "id-ID" : "en-GB", { ...(weekday ? { weekday: "short" } : {}), day: "numeric", month: "short", timeZone: "UTC" });
export const isUp = (e: Event, now: number) => (e.timed === false ? Date.parse(`${e.date}T23:59:59Z`) : e.utcMs) >= now;
