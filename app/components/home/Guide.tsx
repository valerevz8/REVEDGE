"use client";

import { Fragment, useEffect, useState } from "react";
import Header from "./Header";
import { TERMS, useIndonesian } from "./ui";

/** A block is a paragraph, a list of steps or points, or a small table of [term, meaning]. */
type Block = string | { steps: string[] } | { points: string[] } | { table: Array<[string, string]> };
type Section = { key: string; title: string; blocks: Block[] };

const ID: Section[] = [
  { key: "apa", title: "HALVER itu apa", blocks: [
    "HALVER adalah pengukur risiko untuk trader. Tidak ada alat yang bisa memastikan harga naik atau turun, dan HALVER tidak pura-pura bisa. Yang bisa diukur dengan baik adalah seberapa jauh harga bisa bergerak, dan itu yang menentukan apakah posisimu bertahan.",
    { table: [
      ["Seberapa jauh harga bisa bergerak?", "Peluang naik dan turun, lengkap dengan besar persennya."],
      ["Stop-ku aman tidak?", "Peluang stop, target, dan likuidasi tersentuh, sebelum kamu masuk."],
      ["Ini breakout atau fakeout?", "Peluang breakout bertahan 24 jam."],
      ["CPI atau FOMC sebentar lagi, gimana?", "Seberapa tinggi volatilitasnya, dan berapa jarak stop loss yang dibutuhkan."],
      ["Angkanya bisa dipercaya?", "Semua di-backtest, dan error-nya ditampilkan di tab Track record."],
    ] },
  ] },
  { key: "mulai", title: "Membaca halaman Data", blocks: [
    { table: [
      ["Baris harga", "Empat belas aset dalam tiga kelompok: Crypto, Forex, dan Indeks. Klik satu, seluruh halaman ikut berganti. Yield 10 tahun di kelompok Indeks hanya untuk dilihat."],
      ["Grafik kiri", "Harga yang sudah terjadi. Garis titik-titik tegak artinya sekarang."],
      ["Kapsul di kanan", "Tiap kapsul adalah satu langkah waktu ke depan. Bagian transparan menunjukkan range dengan probabilitas 80%, sesuai skala harga. Bagian solid menunjukkan bias arahnya: kalau peluang naik lebih besar, hijaunya memanjang dan merahnya memendek, begitu juga sebaliknya. Selisihnya digambar 8 kali lebih besar supaya terlihat, jadi baca juga angka persennya. Sentuh grafik di titik mana pun untuk melihat peluang harga sampai ke sana."],
      ["Panel kanan", "Peluang naik dan turun beserta besarnya. Pilih Long atau Short untuk mengecek posisi."],
      ["Peluang tersentuh", "Peluang harga menyentuh jarak itu kapan saja selama jangka waktunya, walaupun kemudian balik lagi. Karena itu angkanya lebih besar daripada peluang berakhir di sana."],
      ["Baris angka di bawah grafik", "Volatilitas, volume, taker buy, perubahan 7 hari, dan rilis berikutnya."],
      ["Tab di bawah", "Di mode Trader: trading plan, overview, prediksi, posisi, breakout, event, berita, market, dan track record. Di mode Investor: valuasi, DCA, portofolio, overview, event, berita, dan market."],
      ["Trader atau Investor", "Trader menghitung jam sampai hari. Investor menghitung bulan sampai tahun."],
      ["Lagi bingung?", "Tiga pertanyaan, lalu HALVER menilai kondisinya: kondusif, kecilkan position size, atau mending tunggu. Alasannya selalu ditulis."],
    ] },
    "4H, 1D, 3D, dan 1W di atas grafik adalah jangka ke depan. Riwayat di bawah grafik mengatur seberapa jauh ke belakang yang tampil. 4H ada untuk crypto dan XAU/USD.",
  ] },
  { key: "bias", title: "Bias: bullish atau bearish sekarang", blocks: [
    "Baris paling atas menunjukkan bias aset yang kamu pilih: Bullish, Bearish, atau Netral, dengan persentasenya. HALVER melihat sampai 11 indikator yang biasa dipakai trader, lalu menghitung berapa yang bullish dan berapa yang bearish. Indikator yang netral dihitung setengah, dan selalu ditambah dua indikator netral supaya hasilnya tidak pernah 100%.",
    { table: [["Jangka pendek", "Perubahan 24 jam dan 7 hari, harga vs EMA 20, dan taker buy untuk koin."], ["Jangka menengah", "Perubahan 30 hari, harga vs MA 50, dan struktur harga: higher high dan higher low, atau lower high dan lower low."], ["Makro", "DXY, US 10Y yield, Nasdaq, dan VIX, sesuai pengaruhnya ke aset itu. DXY naik biasanya menekan BTC dan emas, tapi mendorong USD/JPY."], ["Jangka panjang", "Dipakai di mode Investor: harga vs MA 200, MA 50 vs MA 200, perubahan 3 bulan, dan posisi di range 52 minggu."]] },
    "Bearish 64% artinya gabungan indikatornya sekarang 64% ke arah bearish. Itu bukan probabilitas harga turun besok. Peluang arah ada di chart dan tab Prediksi, dan angkanya memang sering dekat 50%. Karena itu bias bisa bullish sementara prediksinya netral: setelah naik tajam kondisi market memang bullish, tapi harga sering koreksi dulu. Di dalam barisnya kamu bisa lihat apa yang terjadi setelah hari-hari yang mirip.",
    "Gunanya supaya kamu tahu posisimu searah atau melawan bias market, dan apa yang berubah dari kemarin.",
  ] },
  { key: "radar", title: "Radar gerakan besar", blocks: [
    "Baris Radar menghitung peluang harga bergerak jauh dalam 24 jam ke depan, ke atas atau ke bawah. Gunanya supaya kamu sempat pasang alert, cek stop loss, atau kecilkan position size sebelum kejadian.",
    { table: [["Gerakan besar", "Setidaknya 1,5x gerakan harian normal aset itu dalam setahun terakhir. Angka persennya selalu ditulis, dan beda untuk tiap aset."], ["Rendah", "Peluangnya di bawah 1,4x biasanya."], ["Waspada", "1,4x sampai 2x biasanya."], ["Siaga", "2x biasanya atau lebih."], ["Sudah mulai naik atau turun", "Ada satu jam yang bergerak 0,75x hari normal atau lebih dalam 24 jam terakhir. Hanya untuk BTC, ETH, SOL, dan BNB."]] },
    "Yang dibaca: volatilitas 24 jam, 7 hari, dan 30 hari terakhir dibanding setahun, jam dan harinya, serta CPI, FOMC, NFP, atau PPI yang akan rilis. Volatilitas cenderung bergerombol, karena itu besarnya gerakan bisa diperkirakan.",
    "Untuk BTC, ETH, SOL, dan BNB ada dua checklist: setup naik dan setup turun. Lengkap kalau tiga syaratnya terpenuhi bersamaan:",
    { table: [["Breakout atau breakdown", "Candle 4H close di luar high atau low 3 hari terakhir."], ["CVD", "Cumulative volume delta: pembelian dikurangi penjualan pakai market order di Binance. Dihitung 24 jam, dan harus lebih kuat dari 1 standar deviasi 60 hari terakhir."], ["Volume", "Rata-rata 24 jam minimal 1,35x rata-rata 30 hari."]] },
    "Kombinasi ini dipilih karena paling beda di backtest. CVD, stochastic, EMA, momentum, dan makro sudah diuji sendiri-sendiri dan digabung, dan tebakan arahnya cuma sedikit lebih baik dari 50/50. Lonjakan CVD tanpa breakout malah sering tidak lanjut. Setup yang lengkap pun lebih sering tidak berakhir jadi gerakan besar, jadi stop loss tetap wajib. Angkanya selalu ditulis di dalam barisnya.",
  ] },
  { key: "hariini", title: "Trade hari ini?", blocks: [
    "Baris Trade hari ini di atas chart menjawab satu pertanyaan untuk aset yang kamu pilih: hari ini boleh trade atau jangan dulu. Tekan barisnya untuk melihat alasannya, arah dan kondisi market, serta ukuran dan stop kalau kamu tetap trade.",
    { table: [["Boleh", "Volatilitas diperkirakan normal atau lebih rendah, dan tidak ada high impact news dalam 24 jam."], ["Boleh, hati-hati", "Volatilitasnya 1 sampai 1,35x normal, atau ada CPI, FOMC, NFP, PPI, atau rapat bank sentral terkait dalam 24 jam."], ["Jangan dulu", "Volatilitasnya 1,35x normal atau lebih, atau high impact news tinggal 3 jam lagi sampai 1 jam setelah keluar."], ["Pasar tutup", "Akhir pekan atau hari libur bursa."], ["Cukup untuk hari ini", "Daily limit kamu sudah tercapai. Kamu sendiri yang mengaturnya di tab Posisi."]] },
    "HALVER menilai seberapa berisiko harinya, bukan ke mana harganya. Volatilitas memang bisa diperkirakan: hari yang ditandai lebih volatil memang lebih sering bergerak ekstrem. Hasil backtest per aset ada di dalam barisnya, dihitung dari data yang sudah ada sebelum hari itu dimulai. Perkiraannya menggabungkan beberapa hari terakhir, 30 hari, dan setahun, jadi bisa berbeda dari Volatilitas di bawah chart yang hanya melihat beberapa hari terakhir.",
    "Boleh bukan berarti pasti profit, dan Jangan dulu bukan berarti pasti loss. Tidak trade juga sebuah keputusan.",
  ] },
  { key: "rencana", title: "Trading plan", blocks: [
    "Tab Trading plan menulis skenario hari ini sebelum terjadi: support dan resistance terdekat, lalu entry, target, dan stop loss kalau salah satunya tembus.",
    { table: [["Area emas", "Range 24 jam dengan probabilitas 80%."], ["Peluang tersentuh", "Peluang harga menyentuh level itu dalam 24 jam."], ["Target", "Support atau resistance berikutnya dengan risk/reward yang masuk akal, atau batas range tiga hari."], ["Stop loss", "Harga yang menginvalidasi setup-nya. Jaraknya punya probabilitas 80% tidak kena dalam 24 jam."], ["Risk/reward", "Jarak ke target dibagi jarak ke stop loss. Di bawah 1 kurang menarik."], ["Bertahan 24 jam (backtest)", "Dari semua breakout level terdekat di masa lalu, berapa yang masih bertahan 24 jam kemudian."]] },
    "Support dan resistance diambil dari swing high dan swing low di 120 candle terakhir: candle 4H untuk crypto, candle 1D untuk yang lain. Plan ini tidak memprediksi sisi mana yang tembus duluan. Tiga jam sebelum sampai satu jam sesudah high impact news, statusnya jadi Wait and see dulu.",
  ] },
  { key: "peta", title: "Market overview", blocks: [
    "Tab Overview menampilkan bias semua aset di satu layar, apakah berubah dari kemarin, dan boleh trade atau tidak. Di mode Investor kolom terakhirnya menunjukkan valuasi. Ketuk satu baris untuk membuka asetnya.",
  ] },
  { key: "murah", title: "Valuasi", blocks: [
    "Di mode Investor, tiap aset diberi skor valuasi 0 sampai 100 terhadap data historisnya sendiri. Skornya rata-rata persentil dari tiga metrik: harga vs MA 200, harga vs MA 2 tahun, dan drawdown dari ATH.",
    { table: [["0 – 19", "Sangat undervalued"], ["20 – 39", "Undervalued"], ["40 – 59", "Fair value"], ["60 – 79", "Overvalued"], ["80 – 100", "Sangat overvalued"]] },
    "Undervalued bukan berarti pasti naik. Tabel di dalamnya menunjukkan return 1 tahun berdasarkan valuasi saat beli, dan untuk beberapa aset beli saat undervalued memang tidak lebih profit. Kolom Sampel tahun menunjukkan seberapa banyak datanya. Makin kecil angkanya, makin lemah buktinya.",
  ] },
  { key: "cicil", title: "DCA", blocks: [
    "DCA (dollar cost averaging) artinya beli rutin dengan nominal tetap. Isi budget per bulan, durasi, dan tanggal beli. HALVER menghitung nominal untuk tanggal berikutnya dan menampilkan backtest-nya. Tombol kalender memasang reminder bulanan di HP kamu.",
    "Kalau DCA dinamis dinyalakan, nominalnya 1,5x budget saat sangat undervalued, 1,25x saat undervalued, 1x saat fair value, 0,75x saat overvalued, dan 0,5x saat sangat overvalued. HALVER juga membandingkan hasil backtest-nya dengan DCA biasa. Rencananya hanya disimpan di browser kamu.",
  ] },
  { key: "porto", title: "Cek portofolio", blocks: [
    "Isi nilai tiap aset yang kamu hold. HALVER menjalankan backtest di sekitar 250 hari bursa terakhir untuk melihat potensi loss harian dan bulanan, diversifikasinya, dan kontribusi risiko tiap aset. Kalau dihitung dalam rupiah, pergerakan USD/IDR ikut dihitung.",
    "Semua hitungannya terjadi di browser kamu dan isinya tidak dikirim ke mana pun. Simulasi rebalancing 10% ke cash hanya menunjukkan efeknya, bukan saran untuk menjual.",
  ] },
  { key: "warna", title: "Warna chart", blocks: [
    "Tombol pengaturan di sebelah 4H, 1D, 3D, dan 1W membuka pilihan warna. Pilih satu pasangan, atau atur warna naik dan turun sendiri. Berlaku di semua chart dan angka naik turun, dan tersimpan di browser yang kamu pakai.",
    "Gambar yang dibagikan tetap memakai warna HALVER.",
  ] },
  { key: "posisi", title: "Mengecek posisi sebelum entry", blocks: [
    { steps: ["Pilih Crypto, Forex, atau Indeks, lalu asetnya.", "Pilih Long atau Short di panel kanan.", "Geser garis Stop dan Target langsung di grafik, atau pakai slider.", "Atur leverage kalau kamu memakainya.", "Lihat angka merah besar: itu peluang stop-mu tersentuh.", "Bandingkan 24 jam, 3 hari, dan 7 hari. Makin lama ditahan, makin besar peluangnya kena."] },
    "Grafik ikut berubah: area merah adalah di luar stop-mu, area hijau di luar target, masing-masing dengan peluang tersentuhnya.",
    { table: [["Di bawah 12%", "Stop loss cukup lebar."], ["12% sampai 32%", "Jaraknya ideal."], ["32% sampai 50%", "Agak ketat. Volatilitas normal saja bisa menyentuhnya."], ["Di atas 50%", "Terlalu ketat. Lebih sering kena daripada tidak."]] },
    "Stop yang jauh bukan berarti lebih baik. Kalau stop dijauhkan, ukuran posisi perlu dikecilkan supaya kerugian maksimalnya tetap sama.",
  ] },
  { key: "ukuran", title: "Position size dan pantauan posisi", blocks: [
    "Di tab Posisi, isi modal dan max loss per trade. Position size = max loss dibagi jarak stop loss. Contoh: modal $1.000, max loss 1%, stop loss 2% dari entry, jadi position size $500. Leverage hanya mengubah modal yang terpakai, bukan kerugian saat kena stop.",
    "Tekan Pantau posisi ini untuk menyimpannya. Selama halaman terbuka, HALVER mengecek ulang dan memberi tanda kalau stop atau target tersentuh, peluang kena stop naik 10 poin atau lebih, likuidasi mendekat, atau ada rilis besar dalam 24 jam.",
    "Tanpa akun, posisi dan tebakan hanya tersimpan di browser yang kamu pakai. Dengan akun, daftarnya sama di semua perangkat, dan akun bisa dihapus kapan saja.",
  ] },
  { key: "disiplin", title: "Daily limit, total exposure, dan kebiasaan", blocks: [
    "Ketiganya ada di tab Posisi.",
    { table: [["Daily limit", "Tentukan max daily loss dalam persen modal dan max trade per hari. Setelah tercapai, HALVER memberi peringatan dan bertanya lagi sebelum posisi baru dipantau. Yang dihitung hanya posisi yang kamu simpan dan tutup di HALVER, menurut hari di perangkatmu."], ["Total exposure", "Posisi dengan korelasi tinggi sebenarnya satu posisi besar. HALVER menjalankan backtest di 250 hari bursa terakhir dan menghitung rata-rata loss di 10% hari terburuk. Angka posisi efektif dihitung dari diversifikasinya."], ["Tutup posisi", "Tulis harga keluarnya, dan hasilnya tercatat. Tanda × di daftar menghapus posisi tanpa mencatat."], ["Kebiasaan trading", "Hasilmu dipecah dua kelompok, misalnya dibuka sebelum high impact news atau tidak. Baru muncul setelah ada 5 hasil di tiap kelompok. Rata-ratanya diukur terhadap rugi yang direncanakan: −1x berarti kena stop."]] },
    "Hasil dicatat olehmu sendiri dan tidak termasuk fee. Dengan sedikit data, perbedaannya bisa kebetulan.",
  ] },
  { key: "bingung", title: "Lagi bingung?", blocks: [
    "HALVER menjumlahkan tanda bahaya dari rencanamu:",
    { table: [["3 poin", "FOMC atau CPI rilis di dalam waktu tahan, atau peluang likuidasi 8% ke atas."], ["2 poin", "Volatilitas di atas 1,5x normal."], ["1 poin", "Volatilitas di atas 1,15x, rilis NFP atau PPI, peluang likuidasi 3% ke atas, jam volatil, breakout yang rawan fakeout, atau bias yang melawan rencanamu."]] },
    "0 poin berarti kondusif, 1 sampai 2 berarti kecilkan position size, 3 ke atas berarti mending tunggu. Batas poin ini aturan HALVER sendiri, belum di-backtest ke hasil trading.",
  ] },
  { key: "investor", title: "Mode Investor", blocks: [
    "HALVER mencoba semua hari di masa lalu sebagai hari beli, lalu melihat hasilnya setelah 3 bulan sampai 3 tahun. Angka di atas kapsul adalah win rate-nya.",
    { table: [["Lump sum", "Semua uang masuk di hari pertama."], ["DCA bulanan", "Nominal yang sama tiap bulan selama jangka itu."], ["Median max drawdown", "Penurunan terdalam selama hold, nilai mediannya."], ["Kondisi serupa di masa lalu", "Hanya hari beli saat drawdown dari ATH mirip hari ini, selisih maksimal 10 poin."]] },
    "Hati-hati dengan angka jangka panjang. Hari beli yang berdekatan hampir sama hasilnya, jadi ribuan hari bisa berarti hanya beberapa periode yang benar-benar terpisah. Jumlahnya selalu ditulis. BTC, ETH, SOL, dan BNB juga koin yang bertahan; banyak koin lain tidak.",
  ] },
  { key: "cuaca", title: "Volatilitas market", blocks: [
    { table: [["Rendah", "Volatilitas di bawah 0,85x normal setahun."], ["Normal", "0,85x sampai 1,15x."], ["Tinggi", "1,15x sampai 1,6x, atau ada FOMC atau CPI dalam 24 jam."], ["Ekstrem", "Di atas 1,6x, atau volatilitas tinggi ditambah FOMC atau CPI."]] },
    "Batang jam menunjukkan jam berapa BTC biasanya paling volatil, dari riwayat beberapa tahun. Hari kerja dan akhir pekan dihitung terpisah.",
  ] },
  { key: "peluang", title: "Dari mana angka peluang itu", blocks: [
    "HALVER mengambil semua candle beberapa tahun terakhir, lalu menghitung seberapa sering harga menyentuh jarak tertentu dalam 24 jam, 3 hari, dan 7 hari. Jaraknya diukur relatif ke volatilitas saat itu, jadi hasilnya bisa dipakai saat volatilitas rendah maupun tinggi.",
    "Volatilitas sekarang digabung dari tiga bacaan: beberapa hari terakhir, 30 hari, dan setahun. Kalau ada CPI, FOMC, atau PPI di dalam jangka yang kamu pilih, jaraknya dilebarkan sesuai volatilitas rilis itu di masa lalu.",
    "Semua backtest tanpa look-ahead bias: untuk menjawab satu hari di masa lalu, HALVER hanya boleh memakai data sebelum hari itu. Hasilnya ada di tab Track record.",
  ] },
  { key: "arah", title: "Arah 4 dan 24 jam", blocks: [
    "Untuk 4 jam, bacaannya satu: gerakan 4 jam terakhir. Setelah bergerak searah, harga sedikit lebih sering berbalik. Untuk BTC, win rate-nya 53,4% dari 5.726 backtest. Sinyal ini hanya dipakai pada koin yang lolos backtest-nya sendiri; yang tidak lolos memakai data historis. Ukuran gerakan 4 jam juga disesuaikan dengan jam, karena sesi US jauh lebih volatil daripada akhir pekan.",
    "Untuk BTC, ETH, SOL, dan BNB, HALVER menghitung peluang harga lebih tinggi 24 jam lagi dari sembilan indikator: trend, momentum, posisi di range 30 hari, taker buy, relative strength, DXY, Nasdaq, dan yield. Batang di sebelah tiap alasan menunjukkan ke mana dan seberapa kuat bacaan itu mendorong.",
    "Arah jangka pendek sangat sulit ditebak. Win rate-nya di backtest sedikit di atas 50%, hampir 50/50. Hal yang sama berlaku untuk strategi trend following di jangka 7 dan 30 hari. Karena itu peluang naik dan turunnya sering dekat 50%, dan angka akurasinya selalu ditulis apa adanya. Pakai arah sebagai konteks, bukan alasan entry.",
    "Yang bisa diandalkan adalah volatilitasnya: probabilitas tiap zona dan range 80%.",
    "Aset lain, dan jangka 3 serta 7 hari di semua aset, memakai cara di bagian Prediksi.",
  ] },
  { key: "prediksi", title: "Prediksi dan riwayatnya", blocks: [
    "Semua aset punya prediksi 1, 3, dan 7 hari. Aset yang tutup di akhir pekan dihitung 1, 3, dan 5 hari bursa. Isinya arah dengan probabilitasnya, range 80%, dan alasannya.",
    { table: [["Makro", "Perubahan 5 sesi terakhir dari DXY, US 10Y yield, Nasdaq, dan VIX."], ["Chart dan harga", "Pola di chart, trend, momentum, posisi di range 30 hari, dan untuk koin juga taker buy serta relative strength."], ["News di timeframe ini", "CPI, FOMC, NFP, atau PPI yang jatuh sebelum prediksinya selesai. Range-nya dilebarkan."]] },
    "Titik awalnya adalah seberapa sering aset itu naik di masa lalu. Tiap bacaan hanya boleh menggeser angka itu sejauh yang terbukti di backtest. Kalau batangnya kosong, indikatornya sudah dicek tapi belum terbukti berguna.",
    { table: [["Kotak", "Satu prediksi. Tingginya range prediksi, lebarnya timeframe-nya. Garisnya harga asli. Emas berarti harga berakhir di dalam, merah berarti keluar."], ["Segitiga", "Arah yang disebut, ke atas atau ke bawah. Hijau berarti benar, merah berarti salah, abu-abu berarti netral dan tidak dihitung. Kalau warna chart kamu ganti, warna naik berarti benar dan warna turun berarti salah."], ["Titik emas di tabel", "Prediksi live yang tidak pernah diubah. Yang lain hasil backtest, arahnya hanya memakai data sebelum tanggal itu."]] },
    "Range-nya bisa diandalkan: akurasinya sekitar 80% di semua aset. Ada juga range 90% yang lebih lebar. Arahnya jauh lebih sulit, win rate-nya di backtest antara sekitar 43% dan 57%. Karena itu HALVER hanya menyebut arah kalau probabilitasnya minimal 52% dan win rate-nya di backtest di atas 52%, termasuk dalam dua tahun terakhir. Selain itu tulisannya Netral. Untuk aset yang uptrend jangka panjang seperti S&P 500, hasilnya sama saja dengan selalu menebak naik. Pakai range-nya untuk mengatur stop dan target, arahnya sebagai konteks.",
    "Hasilnya bisa dibagikan sebagai gambar lewat tombol Bagikan hasilnya. Yang salah ikut ditampilkan.",
  ] },
  { key: "duel", title: "Kamu vs HALVER", blocks: [
    "Di tab Trading plan, Prediksi, dan Valuasi kamu bisa menebak sendiri: harga satu hari lagi lebih tinggi atau lebih rendah dari sekarang. Tebakanmu dicatat bersama arah HALVER saat itu. Satu tebakan berjalan per aset, dan tidak bisa diubah setelah dikirim.",
    "Keduanya dinilai dengan dua harga yang sama: harga waktu kamu menebak dan harga satu hari setelahnya. Aset yang tutup di akhir pekan memakai hari bursa. Kalau harganya tidak bergerak, tebakannya tidak dihitung. TOTAL2 dan TOTAL3 tidak ikut karena tidak punya harga per menit.",
    { table: [["Waktu beda pendapat", "Hanya tebakan yang arahnya berlawanan dengan HALVER. Di sini terlihat siapa yang lebih sering tepat."], ["Rasa yakinmu", "Seberapa sering kamu tepat waktu ragu, lumayan, dan yakin. Garis di tengah batang adalah 50%."]] },
    "Arah harian susah ditebak siapa pun, termasuk HALVER. Gunanya mengenali kebiasaanmu sendiri, bukan sinyal untuk masuk posisi. Skornya hanya kamu yang lihat.",
  ] },
  { key: "notifikasi", title: "Notifikasi", blocks: [
    "Tombol lonceng di atas chart menyalakan notifikasi di browser yang sedang dipakai. Tidak perlu akun, dan setiap perangkat diatur sendiri.",
    { table: [["Posisi yang dipantau", "Saat harga sudah menempuh 75% jarak dari entry ke stop, menyentuh stop, atau menyentuh target."], ["High impact news", "Satu jam sebelum CPI, FOMC, NFP, dan PPI. ECB dan BoE juga, kalau kamu memantau posisi yang terkait."], ["Gerakan besar", "Saat radar aset yang kamu ikuti naik ke Siaga, paling banyak sekali dalam 20 jam, saat setup naik atau turunnya lengkap, dan saat gerakan besarnya sudah mulai."], ["Bias berubah", "Saat bias aset yang kamu ikuti pindah antara Bullish, Netral, dan Bearish. Harus lewat batasnya dengan jelas, dan paling banyak sekali dalam 20 jam per aset."], ["Breakout pola chart", "Saat candle close di luar polanya, untuk aset yang kamu pilih."], ["Hasil tebakan", "Saat tebakanmu di Kamu vs HALVER selesai."], ["Brief pagi", "Sekali sehari jam 07.00 WIB: harga dan range hari ini untuk aset pertama yang kamu pilih, high impact news dalam 24 jam, dan jumlah posisi yang dipantau."], ["Review mingguan", "Minggu jam 19.00 WIB: rilis minggu depan dan ajakan melihat hasilmu."]] },
    "Harga dicek tiap 5 menit. Untuk BTC, ETH, SOL, dan BNB, sentuhan singkat di antara dua pengecekan ikut terbaca. Untuk aset lain bisa terlewat. Tetap pasang stop di exchange atau broker kamu.",
    "Di iPhone dan iPad, pasang dulu HALVER di Layar Utama lewat tombol Bagikan di Safari, lalu nyalakan dari sana. Perlu versi 16.4 ke atas.",
  ] },
  { key: "pola", title: "Pola di chart", blocks: [
    "HALVER mencari 14 pola: triangle, wedge, channel, range, flag, double top dan bottom, serta head and shoulders. Koin dibaca di 4H, aset lain di 1D. Swing high dan swing low baru dihitung setelah tiga candle sesudahnya selesai, jadi polanya tidak berubah belakangan.",
    { table: [["Peluang breakout dan breakdown", "Peluang harga close di luar salah satu trendline lebih dulu, dari jarak ke tiap garis dan hasil pola yang sama di masa lalu."], ["Pola ini sebelumnya", "Berapa kali pola itu muncul di aset sejenis, dan berapa persen yang breakout ke atas."], ["Belum ada pola jelas", "Trendline-nya belum valid. Yang ditampilkan resistance dan support terdekat."]] },
    "Akurasi peluang breakout-nya sekitar 60%, terutama karena level yang lebih dekat biasanya kena duluan. Nama polanya sendiri hampir tidak menambah akurasi: arah menurut teori hanya punya win rate 54% di 2.048 pola forex dan emas. Pakai polanya untuk tahu level mana yang penting.",
  ] },
  { key: "jebakan", title: "Breakout atau fakeout", blocks: [
    "Breakout dihitung saat candle 4H close di luar high atau low 3 hari. HALVER lalu memberi peluang apakah harga masih di luar level itu 24 jam kemudian, dari lima hal:",
    { table: [["Jarak breakout", "Breakout tipis lebih sering gagal. Ini faktor paling kuat."], ["Volume", "Breakout tanpa volume sering hanya liquidity sweep."], ["Taker buy atau sell", "Siapa yang agresif membeli atau menjual pakai market order, dari data transaksi Binance."], ["Candle close", "Close dekat high atau low candle lebih kuat daripada menyisakan wick panjang."], ["Gerakan sebelumnya", "Seberapa jauh harga sudah lari dalam 24 jam."]] },
    { table: [["65% ke atas", "Breakout cenderung valid."], ["50% sampai 65%", "Belum terkonfirmasi."], ["Di bawah 50%", "Rawan fakeout."]] },
    "Bertahan artinya harga masih di luar level, bukan jaminan profit. Cek ini hanya ada untuk BTC, ETH, SOL, dan BNB karena butuh data taker.",
  ] },
  { key: "kalender", title: "Kalender Event", blocks: [
    "Kalender memuat jadwal resmi rilis data AS dan keputusan suku bunga The Fed, ECB, BoE, BoJ, dan BI. Merah berarti high impact, kuning berarti medium impact.",
    { table: [["Pita 35 hari", "Geser untuk melihat event tiap tanggal dalam lima minggu ke depan."], ["Putar reaksinya", "Gerak BTC 24 jam setelah lima rilis terakhir, untuk CPI, PPI, NFP, dan FOMC. Geser grafiknya untuk melihat jam tertentu. Skalanya mengikuti rilis yang dipilih."], ["Posisi kamu sekarang", "Pilih Tanpa posisi, Long, atau Short, dan sarannya ikut berganti. Untuk CPI, PPI, NFP, dan FOMC, Long dan Short juga menjalankan posisimu di semua rilis sebelumnya: berapa kali stop kena, berapa kali target, dan jarak stop yang bertahan di 8 dari 10 rilis."], ["Simpan ke kalender HP", "Menambahkan event itu ke kalender di perangkatmu."]] },
    "Tanggalnya mengikuti hari di tempat rilisnya. Keputusan FOMC jam 14.00 di New York berarti dini hari berikutnya di Indonesia, dan jam WIB-nya selalu ditulis.",
  ] },
  { key: "event", title: "CPI, FOMC, NFP, dan PPI", blocks: [
    "Arah setelah rilis tidak bisa diketahui dari grafik sebelum rilis. HALVER sudah mem-backtest 170 rilis sejak 2023: naik dan turunnya hampir 50/50, dan trend sebelum rilis tidak membantu memprediksi.",
    "Yang bisa disiapkan adalah volatilitasnya. Batang di tab Event menunjukkan berapa kali lipat volatilitas BTC dibanding hari normal di jam yang sama. Baris di bawahnya menunjukkan bagaimana peluang stop yang sama berubah di hari rilis, dan berapa jarak yang diperlukan supaya risikonya tetap sama.",
    "Skenario hasil menjelaskan reaksi yang masuk akal kalau angkanya di bawah, sesuai, atau di atas forecast. Itu skenario, bukan prediksi hasil rilis.",
    "Selama 60 menit setelah rilis, HALVER membaca reaksi dalam empat tahap: sebelum, reaksi awal, apakah bertahan, dan apakah aset lain ikut.",
  ] },
  { key: "market", title: "Berita dan kondisi market", blocks: [
    { table: [["Skor berita", "Dampak dari 10, dihitung dari kata kunci dan sumbernya, belum di-backtest. Hanya berita 36 jam terakhir dengan skor 7 ke atas yang tampil."], ["Kondisi sekarang", "Potret struktur, volume, aset lain, dan altcoin, 0 sampai 100. 50 artinya netral. Ini bukan prediksi."], ["BTC 24 jam ke depan", "Peluang BTC berakhir di atas, di dalam, atau di bawah range 24 jam terakhir. Dari model yang sudah di-backtest."], ["Likuiditas", "High dan low 24 jam, tempat banyak stop loss biasanya berkumpul, plus peluang levelnya tersentuh."], ["Sektor", "Kelompok koin, perubahan 24 jam, dan berapa persen anggotanya yang naik."], ["Syarat entry", "Daftar kondisi yang sudah terpenuhi."]] },
  ] },
  { key: "bukti", title: "Membaca track record", blocks: [
    { table: [["Harian", "Range prediksi di awal tiap hari, dan di mana harga berakhir. Tujuh titik adalah tujuh hari terakhir."], ["Risiko", "Batang abu-abu: probabilitas dari HALVER. Batang emas: yang benar-benar terjadi. Makin sejajar, makin akurat angkanya."], ["Range & arah", "60 hari terakhir. Batang adalah range prediksi, titik adalah harga close-nya. Titik merah artinya di luar range."], ["Live", "Prediksi yang benar-benar tayang di situs ini. Dicatat sebelum hasilnya diketahui dan tidak pernah diubah."]] },
    "Contoh: kalau HALVER bilang 30%, seharusnya itu terjadi sekitar 3 dari 10 kali. Rata-rata error 1 poin berarti kenyataannya antara 29% dan 31%.",
  ] },
  { key: "data", title: "Aset dan sumber data", blocks: [
    { table: [["BTC, ETH, SOL, BNB", "Binance, candle 4 jam, 24 jam sehari."], ["TOTAL2, TOTAL3", "Nilai sekarang dari CoinGecko. Riwayatnya disusun ulang dari 14 altcoin terbesar (TOTAL2 ditambah ETH), jadi grafiknya perkiraan dan bisa beda sedikit dari TradingView."], ["XAU/USD", "Harga spot dari Swissquote. Grafik dan volatilitasnya mengikuti kontrak emas COMEX dari Yahoo Finance, digeser ke level spot. Riwayat 2012 sampai 2022 memakai data spot asli."], ["EUR/USD, GBP/USD, USD/JPY", "Yahoo Finance. Harganya bisa beda beberapa pip dari brokermu."], ["S&P 500, Nasdaq, DXY, USD/IDR", "Yahoo Finance, bisa telat sekitar 15 menit."]] },
    "XAU/USD, forex, dan indeks dihitung dalam hari bursa. Akhir pekan tidak dihitung.",
    "Untuk EUR/USD, GBP/USD, dan USD/JPY, jarak ditulis dalam pip dan ukuran dalam lot standar 100.000. Broker forex menutup posisi berdasarkan saldo seluruh akun, jadi HALVER tidak menampilkan harga likuidasi.",
    "Likuidasi dihitung untuk margin isolated dengan maintenance margin 0,5%. Angka di bursa atau brokermu bisa berbeda.",
  ] },
  { key: "ai", title: "HALVER AI (Pro)", blocks: [
    "Tombol logo di kanan bawah. HALVER AI menjawab pertanyaan soal rencanamu dengan bahasa sehari-hari, hanya memakai data HALVER dan alat cek posisi yang sama. Fitur ini khusus Pro dan segera hadir.",
    "AI bisa keliru, jadi angkanya selalu bisa dicocokkan dengan halaman ini.",
  ] },
  { key: "batas", title: "Yang tidak bisa HALVER lakukan", blocks: [
    { points: ["Memastikan arah harga.", "Menjamin stop dieksekusi di harga yang kamu pasang. Saat market lompat, harganya bisa lebih buruk.", "Memperkirakan kejadian yang belum pernah ada di data."] },
    "HALVER adalah informasi market, bukan saran keuangan. Keputusan akhir di tanganmu.",
  ] },
  { key: "privasi", title: "Privasi", blocks: [
    { table: [
      ["Tanpa akun", "Posisi, tebakan, hasil, daily limit, warna, dan bahasa hanya tersimpan di browsermu. Hapus data situs di browser untuk menghilangkannya."],
      ["Dengan akun", "HALVER menyimpan email, posisi, tebakan, dan hasilmu supaya sama di semua perangkat. Password diurus layanan login Netlify dan tidak bisa dilihat HALVER. Hapus akun menghapus semuanya."],
      ["Notifikasi", "HALVER menyimpan alamat notifikasi browsermu dan pilihanmu. Posisi dan tebakan ikut disimpan hanya kalau kamu minta dipantau. Semuanya dihapus saat notifikasi dimatikan."],
      ["Layanan lain", "Situs ini berjalan di Netlify, yang mencatat data teknis seperti alamat IP. Notifikasi dikirim lewat Google, Apple, Mozilla, atau Microsoft, sesuai browsermu."],
    ] },
    "HALVER tidak memasang iklan atau pelacak, dan tidak menjual datamu. Data harga diambil oleh server HALVER, jadi penyedia data tidak melihat siapa yang membuka halaman.",
  ] },
  { key: "ketentuan", title: "Ketentuan", blocks: [
    { points: [
      "HALVER memberi informasi dan perhitungan, bukan saran investasi dan bukan ajakan membeli atau menjual.",
      "HALVER bukan broker, bursa, atau penasihat berizin. HALVER tidak memegang uangmu dan tidak menjalankan transaksi.",
      "Data harga berasal dari pihak lain. Bisa telat, salah, atau berhenti sementara. Cek lagi harga di exchange atau brokermu.",
      "Notifikasi bisa telat atau tidak sampai. Jangan jadikan pengganti stop.",
      "Hasil masa lalu tidak menjamin hasil berikutnya. Trading, apalagi dengan leverage, bisa menghabiskan modalmu.",
      "Keputusan dan risikonya ada di tanganmu.",
    ] },
  ] },
];

const EN: Section[] = [
  { key: "apa", title: "What HALVER is", blocks: [
    "HALVER measures risk for traders. No tool can be sure whether price goes up or down, and HALVER does not pretend to. What can be measured well is how far price may move, and that decides whether your position survives.",
    { table: [
      ["How far can price move?", "The odds of a rise and a fall, with their size in percent."],
      ["Is my stop safe?", "The chance that your stop, target or liquidation is touched, before you enter."],
      ["Is this a breakout or a fakeout?", "The chance that a breakout holds for 24 hours."],
      ["CPI or FOMC is close, now what?", "How high volatility usually gets, and how much room the stop loss needs."],
      ["Can I trust the numbers?", "All of them are backtested, and the error is shown in the Track record tab."],
    ] },
  ] },
  { key: "mulai", title: "Reading the Data page", blocks: [
    { table: [
      ["Price row", "Fourteen assets in three groups: Crypto, Forex and Indices. Pick one and the whole page follows. The 10-year yield under Indices is for reference."],
      ["Chart, left", "Price that already happened. The dotted upright line is now."],
      ["Capsules, right", "Each capsule is one step ahead in time. The pale part is the 80% probability range, true to the price scale. The solid part shows the bias: when a rise is likelier the green grows and the red shrinks, and the other way round. The difference is drawn 8 times larger so it can be seen, so read the percentages too. Touch the chart anywhere to see the chance of getting there."],
      ["Side panel", "The odds of a rise and a fall with their size. Choose Long or Short to check a position."],
      ["Touches", "The chance that price touches that distance at any moment within the horizon, even if it comes back. That is why it is higher than the chance of ending there."],
      ["Numbers under the chart", "Volatility, volume, taker buys, 7-day change and the next release."],
      ["Tabs below", "In the Trader view: trading plan, overview, prediction, positions, breakouts, events, news, market and track record. In the Investor view: valuation, DCA, portfolio, overview, events, news and market."],
      ["Trader or Investor", "Trader counts hours to days. Investor counts months to years."],
      ["Not sure?", "Three questions, then HALVER rates the conditions: favourable, keep the size small, or better to wait. The reasons are always listed."],
    ] },
    "4H, 1D, 3D and 1W above the chart are the time ahead. History below the chart sets how far back it shows. 4H covers crypto and XAU/USD.",
  ] },
  { key: "bias", title: "Bias: bullish or bearish right now", blocks: [
    "The top line shows the bias of the asset you picked: Bullish, Bearish or Neutral, with a percentage. HALVER looks at up to 11 indicators traders use and counts how many are bullish and how many are bearish. A neutral indicator counts for half, and two neutral ones are always added so that the result never reads 100%.",
    { table: [["Short term", "The 24-hour and 7-day change, price vs EMA 20, and taker buys for coins."], ["Medium term", "The 30-day change, price vs MA 50, and price structure: higher highs and higher lows, or lower highs and lower lows."], ["Macro", "DXY, the US 10Y yield, Nasdaq and VIX, by how they affect that asset. A rising DXY usually weighs on BTC and gold but lifts USD/JPY."], ["Long term", "Used in the Investor view: price vs MA 200, MA 50 vs MA 200, the 3-month change and the place in the 52-week range."]] },
    "Bearish 64% means the indicators combined point 64% to the bearish side right now. It is not the probability that price falls tomorrow. The odds of a direction are on the chart and the Prediction tab, and they often sit near 50%. That is why the bias can read bullish while the prediction is neutral: after a sharp rise the market is bullish now, but price often pulls back first. Inside the line you can see what came after days like this one.",
    "It tells you whether you are trading with or against the state of the market, and what changed since yesterday.",
  ] },
  { key: "radar", title: "Big move radar", blocks: [
    "The Radar line works out the chance that price travels far within the next 24 hours, up or down. It gives you time to set an alert, check your stop loss or cut your position size before it happens.",
    { table: [["Big move", "At least 1.5x the asset's usual daily move over the past year. The percentage is always shown and differs per asset."], ["Low", "The chance is below 1.4x its usual level."], ["Elevated", "1.4x to 2x its usual level."], ["High alert", "2x its usual level or more."], ["Rise or drop under way", "One hour moved 0.75x a usual day or more within the last 24 hours. BTC, ETH, SOL and BNB only."]] },
    "It reads volatility over the last 24 hours, 7 days and 30 days against a year, the hour and weekday, and any CPI, FOMC, NFP or PPI ahead. Volatility comes in clusters, which is why the size of a move can be estimated.",
    "BTC, ETH, SOL and BNB have two checklists: a setup for a rise and one for a drop. A setup is complete when three things hold together:",
    { table: [["Breakout or breakdown", "A 4H candle closes beyond the high or low of the last 3 days."], ["CVD", "Cumulative volume delta: buying minus selling with market orders on Binance. Taken over 24 hours, and it must be stronger than 1 standard deviation of the last 60 days."], ["Volume", "The 24-hour average is at least 1.35x the 30-day average."]] },
    "This combination was chosen because it stood out most in the backtest. CVD, stochastic, EMA, momentum and macro were tested one by one and together, and their call on direction was only slightly better than 50/50. A CVD surge without a breakout often went nowhere. Even a complete setup does not end in a big move most of the time, so a stop loss stays a must. The figures are always shown inside the line.",
  ] },
  { key: "hariini", title: "Trade today?", blocks: [
    "The Trade today line above the chart answers one question for the asset you picked: is today a day to trade it. Press it to see why, the direction and conditions, and the size and stop if you trade anyway.",
    { table: [["Yes", "Volatility is expected to be normal or lower, with no high-impact news within 24 hours."], ["Yes, with care", "Expected volatility of 1 to 1.35x normal, or CPI, FOMC, NFP, PPI or a related central bank meeting falls within 24 hours."], ["Not now", "Expected volatility of 1.35x normal or more, or high-impact news is due within 3 hours or came out less than an hour ago."], ["Market closed", "Weekends and exchange holidays."], ["Enough for today", "Your daily limit has been reached. You set it yourself on the Positions tab."]] },
    "HALVER rates how risky the day is, not where price goes. Volatility can be estimated: days marked as more volatile do turn extreme more often. The backtest for each asset is inside the line, using only data known before each day began. It blends the last few days, 30 days and one year, so it can differ from Volatility under the chart, which looks at the last few days only.",
    "Yes does not mean a sure profit and Not now does not mean a sure loss. Not trading is a decision too.",
  ] },
  { key: "rencana", title: "Trading plan", blocks: [
    "The Trading plan tab writes down today's scenarios before they happen: the nearest support and resistance, then the entry, target and stop loss if one of them breaks.",
    { table: [["Gold area", "The 24-hour range with 80% probability."], ["Chance to touch", "The chance that price touches the level within 24 hours."], ["Target", "The next support or resistance with a sensible risk/reward, or the edge of the three-day range."], ["Stop loss", "The price that invalidates the setup. That distance has an 80% probability of not being hit within 24 hours."], ["Risk/reward", "Distance to the target divided by the distance to the stop loss. Below 1 is unattractive."], ["Held 24 hours (backtest)", "Of all past breakouts of the nearest level, how many still held 24 hours later."]] },
    "Support and resistance are the swing highs and swing lows of the last 120 candles: 4H candles for crypto, 1D candles for the rest. The plan does not predict which side breaks first. From three hours before to one hour after high-impact news it says Wait and see.",
  ] },
  { key: "peta", title: "Market overview", blocks: [
    "The Overview tab puts the bias of every asset on one screen, whether it changed since yesterday, and whether today suits trading it. In the Investor view the last column shows the valuation. Tap a row to open that asset.",
  ] },
  { key: "murah", title: "Valuation", blocks: [
    "In the Investor view each asset gets a valuation score of 0 to 100 against its own history. The score is the average percentile of three metrics: price vs MA 200, price vs the 2-year MA, and the drawdown from ATH.",
    { table: [["0 – 19", "Deeply undervalued"], ["20 – 39", "Undervalued"], ["40 – 59", "Fair value"], ["60 – 79", "Overvalued"], ["80 – 100", "Deeply overvalued"]] },
    "Undervalued does not mean it must rise. The table shows the 1-year return by valuation at purchase, and for some assets buying undervalued did not pay better. Year samples shows how much data there is. The smaller that number, the weaker the evidence.",
  ] },
  { key: "cicil", title: "DCA", blocks: [
    "DCA (dollar cost averaging) means buying regularly with a fixed amount. Fill in a monthly budget, the duration and the buy date. HALVER works out the amount for the next date and shows the backtest. The calendar button adds a monthly reminder to your phone.",
    "With Dynamic DCA switched on, the amount is 1.5x the budget when deeply undervalued, 1.25x when undervalued, 1x at fair value, 0.75x when overvalued and 0.5x when deeply overvalued. HALVER also compares its backtest with regular DCA. The plan is kept in your browser only.",
  ] },
  { key: "porto", title: "Portfolio check", blocks: [
    "Enter what each thing you hold is worth. HALVER runs it through about 250 past trading days to see how hard it can fall in a day and in a month, whether the assets are truly different, and which one causes most of the loss. Counted in rupiah, moves of the dollar are included.",
    "All of this is worked out in your browser and sent nowhere. The simulation of moving 10% to cash only shows the effect; it is not advice to sell.",
  ] },
  { key: "warna", title: "Chart colours", blocks: [
    "The settings button next to 4H, 1D, 3D and 1W opens the colours. Pick a pair, or set your own for up and down. They apply to every chart and every up or down number, and are kept in the browser you use.",
    "Shared images keep HALVER's colours.",
  ] },
  { key: "posisi", title: "Checking a position before you enter", blocks: [
    { steps: ["Pick Crypto, Forex or Indices, then the asset.", "Choose Long or Short in the side panel.", "Drag the Stop and Target lines in the chart, or use the sliders.", "Set the leverage if you use it.", "Read the large red number: the chance your stop is touched.", "Compare 24 hours, 3 days and 7 days. The longer you hold, the higher the chance."] },
    "The chart changes with you: the red area lies beyond your stop, the green area beyond your target, each with its chance of being touched.",
    { table: [["Below 12%", "The stop has plenty of room."], ["12% to 32%", "A fair distance."], ["32% to 50%", "A bit tight. Normal volatility can reach it."], ["Above 50%", "Too tight. Hit more often than not."]] },
    "A wider stop is not simply better. When you move it away, the position has to shrink to keep the same maximum loss.",
  ] },
  { key: "ukuran", title: "Sizing and watching a position", blocks: [
    "In the Positions tab, enter your capital and the most you accept to lose on a trade. Position size = that loss divided by the stop distance. With $1,000, a 1% limit and a stop 2% away, the size is $500. Leverage only changes the margin used, not the loss when the stop is hit.",
    "Press Watch this position to save it. While the page is open HALVER rechecks it and flags a touched stop or target, a stop chance that rose by 10 points or more, liquidation coming close, or a big release within 24 hours.",
    "Without an account, positions and guesses are kept only in the browser you use. With an account the list is the same on every device, and you can delete the account at any time.",
  ] },
  { key: "disiplin", title: "Daily limit, total exposure and habits", blocks: [
    "All three are in the Positions tab.",
    { table: [["Daily limit", "Set your max daily loss, as a percentage of your capital, and the max trades per day. Once reached, HALVER warns you and asks again before it watches a new position. It counts only positions you save and close in HALVER, by the day on your device."], ["Total exposure", "Highly correlated positions are really one large position. HALVER backtests your positions over the last 250 trading days and gives the average loss on the worst 10% of days. The number of effective positions follows from how well they diversify."], ["Close position", "Enter the exit price and the result is written down. The × in the list removes a position without recording it."], ["Trading habits", "Your results are split in two groups, such as opened before a big release or not. They appear once each group has 5 results. Averages are measured in planned losses: −1x means the stop was hit."]] },
    "You record the results yourself, and fees are not included. With little data, a difference can be luck.",
  ] },
  { key: "bingung", title: "Not sure?", blocks: [
    "HALVER adds up the warning signs in your plan:",
    { table: [["3 points", "FOMC or CPI comes out while you hold, or the chance of liquidation is 8% or more."], ["2 points", "Volatility above 1.5x normal."], ["1 point", "Volatility above 1.15x, an NFP or PPI release, a 3% or higher chance of liquidation, volatile hours, a breakout that looks like a fakeout, or a bias against your plan."]] },
    "0 points means favourable, 1 to 2 means keep the size small, 3 or more means better to wait. These limits are HALVER's own rule and have not been backtested on trading results.",
  ] },
  { key: "investor", title: "Investor view", blocks: [
    "HALVER takes every past day as a buying day and looks at the result 3 months to 3 years later. The number above a capsule is the share that ended in profit.",
    { table: [["Lump sum", "All the money goes in on day one."], ["Monthly DCA", "The same amount every month over that period."], ["Median max drawdown", "The deepest fall while holding, at the median."], ["Similar conditions before", "Only days when price was about as far below its ATH as now, within 10 points."]] },
    "Be careful with long periods. Neighbouring buying days end almost the same, so thousands of days can mean only a few separate periods. That count is always shown. BTC, ETH, SOL and BNB are also coins that survived; many did not.",
  ] },
  { key: "cuaca", title: "Market volatility", blocks: [
    { table: [["Low", "Volatility below 0.85x of its year."], ["Normal", "0.85x to 1.15x."], ["High", "1.15x to 1.6x, or FOMC or CPI within 24 hours."], ["Extreme", "Above 1.6x, or high volatility with FOMC or CPI ahead."]] },
    "The hour bars show when BTC is usually most volatile, from several years of history. Weekdays and weekends are counted apart.",
  ] },
  { key: "peluang", title: "Where the chances come from", blocks: [
    "HALVER takes every candle of the past years and counts how often price touched a given distance within 24 hours, 3 days and 7 days. Distance is measured against volatility at that moment, so the result holds in low and in high volatility.",
    "Current volatility blends three readings: the last few days, 30 days and one year. When CPI, FOMC or PPI falls inside your horizon, the range is widened by how hard that release hit in the past.",
    "Every backtest avoids look-ahead bias: to answer for a past day, HALVER may only use data from before that day. The results are in the Track record tab.",
  ] },
  { key: "arah", title: "4-hour and 24-hour direction", blocks: [
    "For 4 hours there is one reading: the move of the last 4 hours. After a move, price turns around slightly more often than it carries on. For BTC the win rate was 53.4% over 5,726 backtests. It is used only for coins where it passed its own backtest; the others use history. The size of a 4-hour move also follows the clock, because the US session is far more volatile than a weekend.",
    "For BTC, ETH, SOL and BNB, HALVER estimates the chance that price is higher 24 hours from now, from nine readings: trend, momentum, place in the 30-day range, taker buys, relative strength, the dollar, Nasdaq and yields. The bar beside each reason shows which way it pushes and how hard.",
    "Short-term direction is very hard to call. Its backtest win rate is only slightly above 50%, close to 50/50. The same went for trend-following rules over 7 and 30 days. That is why the odds often sit near 50%, and the real accuracy is always printed. Use direction as context, not as a reason to enter.",
    "The size of the move is the dependable part: the chance of each zone and the 8-in-10 range.",
    "Other assets, and the 3-day and 7-day spans of every asset, work as described under Predictions.",
  ] },
  { key: "prediksi", title: "Predictions and their history", blocks: [
    "Every asset has a prediction for 1, 3 and 7 days. Markets that close count 1, 3 and 5 trading days. Each one gives a direction with its probability, the 80% range, and the reasons.",
    { table: [["Macro", "The change over the last 5 sessions of the US dollar (DXY), the US 10-year yield, Nasdaq and VIX, the market's fear gauge."], ["Chart and price", "Chart patterns, trend, momentum, place in the 30-day range, and for coins also taker buys and relative strength."], ["Releases on the way", "CPI, FOMC, NFP or PPI due before the prediction ends. The range is widened."]] },
    "The starting point is how often the asset rose in the past. A reading may move that number only as far as its backtest supports. An empty bar means it was checked but has not proven useful.",
    { table: [["Block", "One prediction. Its height is the range that was given, its width the span. The line is the real price. Gold means price ended inside, red means outside."], ["Triangle", "The named direction, up or down. Green means right, red means wrong, grey means the odds were balanced and it is not counted. With your own chart colours, the up colour means right and the down colour wrong."], ["Gold dot in the table", "Written down when the prediction was made and never changed. The others are worked out afterwards, with the direction using only earlier data."]] },
    "The range is dependable: about 80% accurate for every asset. There is also a wider 90% range. Direction is far harder, with a backtest win rate between about 43% and 57%. So HALVER names a side only when its probability is at least 52% and its backtest win rate is above 52%, the last two years included. Otherwise it says Neutral. For assets in a long-term uptrend, like the S&P 500, the result equals always guessing up. Use the range for your stop and target, and the direction as context.",
    "Share the results turns them into an image. The misses are on it as well.",
  ] },
  { key: "duel", title: "You vs HALVER", blocks: [
    "On the Trading plan, Prediction and Valuation tabs you can make your own guess: will price be higher or lower one day from now? It is kept next to the direction HALVER gave at that moment. One running guess per asset, and it cannot be changed once it is in.",
    "Both are judged by the same two prices: the one when you guessed and the one a day later. Markets that close at the weekend use trading days. If price did not move, the guess does not count. TOTAL2 and TOTAL3 are left out because they have no price by the minute.",
    { table: [["When you disagreed", "Only guesses where you and HALVER named opposite sides. This shows who is right more often."], ["How sure you were", "How often you were right when unsure, leaning and sure. The line in the middle of the bar is 50%."]] },
    "Daily direction is hard for anyone, HALVER included. This is for getting to know your own habits, not a signal to open a position. Only you can see your score.",
  ] },
  { key: "notifikasi", title: "Alerts", blocks: [
    "The bell above the chart switches alerts on in the browser you are using. No account needed, and each device has its own settings.",
    { table: [["Watched positions", "When price has covered 75% of the way from the entry to the stop, touches the stop, or touches the target."], ["High-impact news", "One hour before CPI, FOMC, NFP and PPI. Also the ECB and BoE, when you watch a position they affect."], ["Big moves", "When the radar of an asset you follow rises to High alert, at most once in 20 hours, when a setup is complete, and when a big move has begun."], ["Bias changes", "When the bias of an asset you follow moves between Bullish, Neutral and Bearish. It has to pass the line clearly, and at most once in 20 hours per asset."], ["Chart pattern breakout", "When a candle closes outside the pattern, for the assets you pick."], ["Guess results", "When a guess in You vs HALVER is over."], ["Morning brief", "Once a day at 07:00 Jakarta time: price and today's range for the first asset you picked, big releases within 24 hours, and how many positions are watched."], ["Weekly review", "Sundays at 19:00 Jakarta time: next week's releases and a nudge to look at your results."]] },
    "Prices are checked every 5 minutes. For BTC, ETH, SOL and BNB, a short touch between two checks is seen as well. For other assets it can be missed. Always keep a stop at your exchange or broker.",
    "On iPhone and iPad, first add HALVER to the Home Screen from Safari's Share button and switch alerts on there. Needs version 16.4 or later.",
  ] },
  { key: "pola", title: "Chart patterns", blocks: [
    "HALVER looks for 14 patterns: triangles, wedges, channels, ranges, flags, double tops and bottoms, and head and shoulders. Coins are read on 4H, other assets on 1D. A high or low counts only after the next three candles have closed, so a pattern does not change afterwards.",
    { table: [["Breakout and breakdown odds", "The chance that price closes beyond one of the trendlines first, from the distance to each line and what the same pattern did before."], ["This pattern before", "How often it appeared in similar assets, and the share that broke upwards."], ["No clear pattern", "The trendlines are not valid yet. You see the nearest resistance and support."]] },
    "The breakout odds are about 60% accurate, mostly because the nearer level tends to be hit first. The name of the pattern adds almost nothing: the textbook side had a 54% win rate over 2,048 currency and gold patterns. Use a pattern to see which levels matter.",
  ] },
  { key: "jebakan", title: "Breakout or fakeout", blocks: [
    "A breakout counts when a 4-hour candle closes beyond the 3-day high or low. HALVER then gives the chance that price is still beyond that level 24 hours later, from five things:",
    { table: [["Distance", "Thin breakouts fail more often. This is the strongest factor."], ["Volume", "A breakout without volume is often just a liquidity sweep."], ["Taker buys or sells", "Who is willing to trade at market price, from Binance trades."], ["Candle close", "A close near the extreme beats a long wick."], ["The move before", "How far price had already run in 24 hours."]] },
    { table: [["65% and up", "Breakout looks valid."], ["50% to 65%", "Not confirmed yet."], ["Below 50%", "Likely a fakeout."]] },
    "Holding means price is still beyond the level. It does not guarantee a profit. The check covers BTC, ETH, SOL and BNB only, because it needs taker data.",
  ] },
  { key: "kalender", title: "Event Calendar", blocks: [
    "The calendar holds the official schedule of US data and of the rate decisions by the Fed, ECB, BoE, BoJ and Bank Indonesia. Red means high impact, yellow means caution.",
    { table: [["35-day ribbon", "Drag along it to see the events of the next five weeks."], ["Play the reaction", "How BTC moved in the 24 hours after the last five releases, for CPI, PPI, NFP and FOMC. Drag the chart to see a given hour. The scale follows the release you pick."], ["Your position now", "Choose No position, Long or Short, and the advice changes with it. For CPI, PPI, NFP and FOMC, Long and Short also run your position through every past release: how often the stop was hit, how often the target, and the stop distance that survived 8 of 10."], ["Add to phone calendar", "Adds the event to the calendar on your device."]] },
    "Dates follow the place of the release. An FOMC decision at 14:00 in New York is early the next morning in Indonesia, and the WIB time is always shown.",
  ] },
  { key: "event", title: "CPI, FOMC, NFP and PPI", blocks: [
    "The direction after a release cannot be read from the chart before it. HALVER backtested 170 releases since 2023: ups and downs were almost 50/50, and the trend before did not help.",
    "What you can prepare for is the volatility. The bars in the Event tab show how many times higher BTC's volatility was than on a normal day at the same hour. The rows below show how the chance of the same stop changes on release day, and the distance that keeps the risk equal.",
    "Outcome scenarios describe the reaction that would make sense for a number below, in line with or above expectations. They are scenarios, not a forecast of the number.",
    "For 60 minutes after a release HALVER reads the reaction in four phases: before, first reaction, whether it holds, and whether other assets follow.",
  ] },
  { key: "market", title: "News and market conditions", blocks: [
    { table: [["News score", "Impact out of 10, worked out from key words and the source, not backtested. Only stories from the last 36 hours scoring 7 or more are shown."], ["Conditions now", "A snapshot of structure, volume, other assets and altcoins, 0 to 100. 50 is neutral. It is not a prediction."], ["BTC over the next 24 hours", "The chance that BTC ends above, inside or below its past 24-hour range. From the backtested model."], ["Liquidity", "The 24-hour high and low, where many stop orders usually sit, with the chance that each is touched."], ["Sectors", "Groups of coins, their 24-hour change and the share of members that rose."], ["Entry checks", "Conditions that are met right now."]] },
  ] },
  { key: "bukti", title: "Reading the track record", blocks: [
    { table: [["Daily", "The range HALVER's method gave at the start of each day, and where price ended. The seven dots are the last seven days."], ["Risk", "Grey bar: the chance HALVER stated. Gold bar: what really happened. The more level they are, the more honest the numbers."], ["Range & direction", "The last 60 days. Each bar is the range given, each dot where price ended. A red dot is a miss."], ["Live", "Forecasts that were really shown on this site, saved before the outcome was known and never edited."]] },
    "For example: when HALVER says 30%, it should happen about 3 times out of 10. An average error of 1 point means reality was between 29% and 31%.",
  ] },
  { key: "data", title: "Assets and data sources", blocks: [
    { table: [["BTC, ETH, SOL, BNB", "Binance, 4-hour candles, around the clock."], ["TOTAL2, TOTAL3", "Current value from CoinGecko. The history is rebuilt from the 14 largest altcoins (plus ETH for TOTAL2), so the chart is an estimate and can differ slightly from TradingView."], ["XAU/USD", "Spot price from Swissquote. The chart and volatility follow the COMEX gold contract from Yahoo Finance, moved to the spot level. History from 2012 to 2022 uses real spot data."], ["EUR/USD, GBP/USD, USD/JPY", "Yahoo Finance. Prices can be a few pips away from your broker's."], ["S&P 500, Nasdaq, DXY, USD/IDR", "Yahoo Finance, up to about 15 minutes late."]] },
    "XAU/USD, currencies and indices are counted in trading days. Weekends do not count.",
    "For EUR/USD, GBP/USD and USD/JPY, distances are in pips and sizes in standard lots of 100,000. Forex brokers close positions on the balance of the whole account, so HALVER shows no liquidation price.",
    "Liquidation assumes isolated margin with a 0.5% maintenance margin. Your exchange or broker can use another figure.",
  ] },
  { key: "ai", title: "HALVER AI (Pro)", blocks: [
    "The logo button in the bottom right corner. HALVER AI answers questions about your plan in plain words, using only HALVER's data and the same position checker. It is part of Pro and coming soon.",
    "The AI can be wrong, so its numbers can always be checked against this page.",
  ] },
  { key: "batas", title: "What HALVER cannot do", blocks: [
    { points: ["Be certain about direction.", "Guarantee that your stop fills at the price you set. When the market jumps, the fill can be worse.", "Foresee events that never appeared in the data."] },
    "HALVER is market information, not financial advice. You make the final call.",
  ] },
  { key: "privasi", title: "Privacy", blocks: [
    { table: [
      ["Without an account", "Positions, guesses, results, the daily limit, colours and language stay in your browser only. Clear the site data in your browser to remove them."],
      ["With an account", "HALVER keeps your email, positions, guesses and results so every device shows the same. Passwords are handled by Netlify's sign-in service and HALVER cannot see them. Deleting the account deletes all of it."],
      ["Alerts", "HALVER keeps your browser's push address and your choices. Positions and guesses are kept too, only if you ask to have them watched. Turning alerts off deletes all of it."],
      ["Other services", "The site runs on Netlify, which logs technical data such as IP addresses. Alerts travel through Google, Apple, Mozilla or Microsoft, depending on your browser."],
    ] },
    "HALVER has no ads or trackers and does not sell your data. Prices are fetched by HALVER's server, so data providers do not see who opens the page.",
  ] },
  { key: "ketentuan", title: "Terms of use", blocks: [
    { points: [
      "HALVER gives information and calculations, not investment advice and not an invitation to buy or sell.",
      "HALVER is not a broker, an exchange or a licensed adviser. It never holds your money and never places a trade.",
      "Prices come from others. They can be late, wrong or missing for a while. Check the price at your exchange or broker.",
      "Alerts can be late or never arrive. They do not replace a stop.",
      "Past results do not guarantee what comes next. Trading, above all with leverage, can cost you all of your capital.",
      "The decision and its risk are yours.",
    ] },
  ] },
];

export default function Guide() {
  const id = useIndonesian(), sections = id ? ID : EN, terms = Object.values(TERMS).map((t) => t[id ? "id" : "en"]);
  const all = [...sections.map(({ key, title }) => [key, title]), ["istilah", id ? "Kamus istilah" : "Terms"]];
  const [at, setAt] = useState(all[0][0]);
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => { const first = entries.find((e) => e.isIntersecting); if (first) setAt(first.target.id); }, { rootMargin: "-12% 0px -70% 0px" });
    document.querySelectorAll(".hv-guide section[id]").forEach((node) => seen.observe(node));
    return () => seen.disconnect();
  }, [id]);
  return (
    <main className="hv" data-no-translate>
      <Header page="guide" />
      <div className="shell hv-guide">
        <nav aria-label={id ? "Daftar isi" : "Contents"}><h1>{id ? "Panduan" : "Guide"}</h1><ul>{all.map(([key, title]) => <li key={key}><a href={`#${key}`} aria-current={key === at ? "true" : undefined}>{title}</a></li>)}</ul></nav>
        <article>
          {sections.map((s) => <section key={s.key} id={s.key}><h2>{s.title}</h2>{s.blocks.map((b, i) => typeof b === "string" ? <p key={i}>{b}</p>
            : "steps" in b ? <ol key={i}>{b.steps.map((x) => <li key={x}>{x}</li>)}</ol>
            : "points" in b ? <ul key={i}>{b.points.map((x) => <li key={x}>{x}</li>)}</ul>
            : <dl key={i}>{b.table.map(([term, text]) => <Fragment key={term}><dt>{term}</dt><dd>{text}</dd></Fragment>)}</dl>)}</section>)}
          <section id="istilah"><h2>{id ? "Kamus istilah" : "Terms"}</h2><dl>{terms.map(([term, text]) => <Fragment key={term}><dt>{term}</dt><dd>{text}</dd></Fragment>)}</dl></section>
        </article>
      </div>
    </main>
  );
}
