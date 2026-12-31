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
      ["Ini asli atau jebakan?", "Peluang tembusan bertahan 24 jam."],
      ["CPI atau FOMC sebentar lagi, gimana?", "Seberapa keras guncangannya, dan berapa jarak stop yang dibutuhkan."],
      ["Angkanya bisa dipercaya?", "Semua diuji ke masa lalu, dan selisihnya ditampilkan di tab Rekam jejak."],
    ] },
  ] },
  { key: "mulai", title: "Membaca halaman Data", blocks: [
    { table: [
      ["Baris harga", "Empat belas aset dalam tiga kelompok: Crypto, Forex, dan Indeks. Klik satu, seluruh halaman ikut berganti. Yield 10 tahun di kelompok Indeks hanya untuk dilihat."],
      ["Grafik kiri", "Harga yang sudah terjadi. Garis titik-titik tegak artinya sekarang."],
      ["Kapsul di kanan", "Tiap kapsul adalah satu langkah waktu ke depan. Bagian pudar menunjukkan rentang harga yang memuat 8 dari 10 kejadian, sesuai skala harga. Bagian pekat menunjukkan condong arahnya: kalau peluang naik lebih besar, hijaunya memanjang dan merahnya memendek, begitu juga sebaliknya. Selisihnya digambar 8 kali lebih besar supaya terlihat, jadi baca juga angka persennya. Sentuh grafik di titik mana pun untuk melihat peluang harga sampai ke sana."],
      ["Panel kanan", "Peluang naik dan turun beserta besarnya. Pilih Long atau Short untuk mengecek posisi."],
      ["Sempat menyentuh", "Peluang harga menyentuh jarak itu kapan saja selama jangka waktunya, walaupun kemudian balik lagi. Karena itu angkanya lebih besar daripada peluang berakhir di sana."],
      ["Baris angka di bawah grafik", "Volatilitas, volume, pembeli agresif, perubahan 7 hari, dan rilis berikutnya."],
      ["Tab di bawah", "Prediksi dan riwayatnya, posisi, jebakan, event, berita, cuaca dan kondisi market, dan rekam jejak."],
      ["Trader atau Investor", "Trader menghitung jam sampai hari. Investor menghitung bulan sampai tahun."],
      ["Lagi bingung?", "Tiga pertanyaan, lalu HALVER menilai kondisinya: tenang, kecilkan ukuran, atau mending tunggu. Alasannya selalu ditulis."],
    ] },
    "4H, 1D, 3D, dan 1W di atas grafik adalah jangka ke depan. Riwayat di bawah grafik mengatur seberapa jauh ke belakang yang tampil. 4H ada untuk crypto dan XAU/USD.",
  ] },
  { key: "bias", title: "Bullish atau bearish hari ini", blocks: [
    "Baris paling atas membaca keadaan aset yang kamu pilih: Bullish, Bearish, atau Netral, dengan persentasenya. HALVER melihat sampai 11 tanda yang biasa dipakai trader, lalu menghitung berapa yang menunjuk naik dan berapa yang menunjuk turun. Tanda yang netral dihitung setengah, dan selalu ditambah dua tanda netral supaya hasilnya tidak pernah 100%.",
    { table: [["Jangka pendek", "Gerakan 24 jam dan 7 hari, harga terhadap rata-rata 20 hari, dan pembeli agresif untuk koin."], ["Jangka menengah", "Gerakan sebulan, harga terhadap rata-rata 50 hari, dan apakah puncak serta dasarnya makin tinggi atau makin rendah."], ["Makro", "Dolar AS, yield obligasi AS 10 tahun, Nasdaq, dan VIX, sesuai pengaruhnya ke aset itu. Dolar naik biasanya menekan BTC dan emas, tapi mendorong USD/JPY."], ["Jangka panjang", "Dipakai di mode Investor: harga terhadap rata-rata 200 hari, rata-rata 50 lawan 200, gerakan 3 bulan, dan posisi di rentang setahun."]] },
    "Bearish 64% artinya tanda-tandanya sekarang condong 64% ke bearish. Itu bukan peluang harga turun besok. Peluang arah ada di chart dan tab Prediksi, dan angkanya memang sering dekat 50%. Di dalam barisnya kamu bisa lihat apa yang terjadi setelah hari-hari yang mirip.",
    "Gunanya supaya kamu tahu sedang melawan atau searah keadaan market, dan apa yang berubah dari kemarin.",
  ] },
  { key: "hariini", title: "Trade hari ini?", blocks: [
    "Baris kedua di atas chart menjawab satu pertanyaan untuk aset yang kamu pilih: hari ini boleh trade atau jangan dulu. Tekan barisnya untuk melihat alasannya, arah dan kondisi market, serta ukuran dan stop kalau kamu tetap trade.",
    { table: [["Boleh", "Gerakan hari ini diperkirakan tidak lebih besar dari biasa dan tidak ada rilis besar dalam 24 jam."], ["Boleh, hati-hati", "Gerakannya 1 sampai 1,35x hari biasa, atau ada CPI, FOMC, NFP, PPI, atau rapat bank sentral terkait dalam 24 jam."], ["Jangan dulu", "Gerakannya 1,35x hari biasa atau lebih, atau rilis besar tinggal 3 jam lagi sampai 1 jam setelah keluar."], ["Pasar tutup", "Akhir pekan atau hari libur bursa."], ["Cukup untuk hari ini", "Batas di Rem harian sudah tercapai. Batasnya kamu sendiri yang pasang di tab Posisi."]] },
    "HALVER menilai seberapa berisiko harinya, bukan ke mana harganya. Itu bagian yang memang bisa diperkirakan: hari yang ditandai lebih liar memang lebih sering bergerak liar. Angka ujinya per aset ada di dalam barisnya, dihitung dari data yang sudah ada sebelum hari itu dimulai. Perkiraannya menggabungkan beberapa hari terakhir, 30 hari, dan setahun, jadi bisa berbeda dari Volatilitas di bawah chart yang hanya melihat beberapa hari terakhir.",
    "Boleh bukan berarti pasti untung, dan Jangan dulu bukan berarti pasti rugi. Tidak trade juga sebuah keputusan.",
  ] },
  { key: "rencana", title: "Rencana hari ini", blocks: [
    "Tab Rencana menulis apa yang ditunggu hari ini sebelum kejadian. Ada level penting di atas dan di bawah harga, lalu apa artinya kalau salah satunya tembus.",
    { table: [["Pita emas", "Tempat 8 dari 10 hari berakhir."], ["Kesentuh", "Peluang harga menyentuh level itu dalam 24 jam."], ["Sasaran", "Level berikutnya yang jaraknya sepadan dengan risikonya, atau batas gerakan tiga hari."], ["Batal", "Harga yang membuktikan idenya salah. Jaraknya bertahan 8 dari 10 kali dalam sehari."], ["Hasil dibanding risiko", "Jarak ke sasaran dibagi jarak ke batal. Di bawah 1x belum sepadan."], ["Masih di luar sehari kemudian", "Dari semua tembusan level terdekat di masa lalu, berapa yang masih bertahan sehari setelahnya."]] },
    "Levelnya dari titik balik harga di 120 candle terakhir: candle 4H untuk crypto, candle 1D untuk yang lain. Rencana ini tidak menebak atas atau bawah yang tembus duluan. Tiga jam sebelum sampai satu jam sesudah rilis besar, tulisannya jadi Hari ini nunggu dulu.",
  ] },
  { key: "peta", title: "Peta semua aset", blocks: [
    "Tab Peta menaruh semua aset di satu layar: condong ke mana, berubah atau tidak dari kemarin, dan boleh trade atau tidak. Di mode Investor kolom terakhirnya menunjukkan murah atau mahal. Ketuk satu baris untuk membuka asetnya.",
  ] },
  { key: "murah", title: "Murah atau mahal", blocks: [
    "Di mode Investor, tiap aset dinilai 0 sampai 100 terhadap sejarahnya sendiri. Nilainya rata-rata dari tiga peringkat: harga terhadap rata-rata 200 hari, terhadap rata-rata dua tahun, dan jarak dari puncak tertingginya.",
    { table: [["0 – 19", "Murah banget"], ["20 – 39", "Murah"], ["40 – 59", "Wajar"], ["60 – 79", "Mahal"], ["80 – 100", "Mahal banget"]] },
    "Murah bukan berarti pasti naik. Tabel di dalamnya menunjukkan apa yang terjadi setahun setelah hari-hari seperti itu, dan untuk beberapa aset beli waktu murah memang tidak lebih untung. Kolom Tahun terpisah menunjukkan berapa kali kondisinya benar-benar terjadi. Makin kecil angkanya, makin lemah buktinya.",
  ] },
  { key: "cicil", title: "Rencana cicil", blocks: [
    "Isi budget per bulan, lama cicilan, dan tanggalnya. HALVER menghitung jumlah untuk tanggal beli berikutnya dan menunjukkan hasil rencana yang sama di masa lalu. Tombol kalender memasang pengingat bulanan di HP kamu.",
    "Kalau Tambah waktu murah dinyalakan, jumlahnya 1,5x budget saat murah banget, 1,25x saat murah, 1x saat wajar, 0,75x saat mahal, dan 0,5x saat mahal banget. HALVER juga menunjukkan apakah cara itu benar-benar membantu waktu diuji. Rencananya hanya disimpan di browser kamu.",
  ] },
  { key: "porto", title: "Cek portofolio", blocks: [
    "Isi nilai tiap aset yang kamu pegang. HALVER menjalankan isinya di sekitar 250 hari bursa terakhir untuk melihat seberapa keras nilainya bisa turun dalam sehari dan sebulan, apakah asetnya benar-benar beda, dan mana yang paling menyumbang rugi. Kalau dihitung dalam rupiah, naik turunnya dolar ikut dihitung.",
    "Semua hitungannya terjadi di browser kamu dan isinya tidak dikirim ke mana pun. Simulasi pindah 10% ke kas hanya menunjukkan akibatnya, bukan saran untuk menjual.",
  ] },
  { key: "warna", title: "Warna chart", blocks: [
    "Tombol pengaturan di sebelah 4H, 1D, 3D, dan 1W membuka pilihan warna. Pilih satu pasangan, atau atur warna naik dan turun sendiri. Berlaku di semua chart dan angka naik turun, dan tersimpan di browser yang kamu pakai.",
    "Gambar yang dibagikan tetap memakai warna HALVER.",
  ] },
  { key: "posisi", title: "Mengecek posisi sebelum entry", blocks: [
    { steps: ["Pilih Crypto, Forex, atau Indeks, lalu asetnya.", "Pilih Long atau Short di panel kanan.", "Geser garis Stop dan Target langsung di grafik, atau pakai slider.", "Atur leverage kalau kamu memakainya.", "Lihat angka merah besar: itu peluang stop-mu tersentuh.", "Bandingkan 24 jam, 3 hari, dan 7 hari. Makin lama ditahan, makin besar peluangnya kena."] },
    "Grafik ikut berubah: area merah adalah di luar stop-mu, area hijau di luar target, masing-masing dengan peluang tersentuhnya.",
    { table: [["Di bawah 12%", "Stop longgar."], ["12% sampai 32%", "Jaraknya wajar."], ["32% sampai 50%", "Agak dekat. Gerakan biasa saja bisa menyentuhnya."], ["Di atas 50%", "Terlalu dekat. Lebih sering kena daripada tidak."]] },
    "Stop yang jauh bukan berarti lebih baik. Kalau stop dijauhkan, ukuran posisi perlu dikecilkan supaya kerugian maksimalnya tetap sama.",
  ] },
  { key: "ukuran", title: "Ukuran dan pantauan posisi", blocks: [
    "Di tab Posisi, isi modal dan batas rugi per trade. Ukuran posisi = batas rugi dibagi jarak stop. Contoh: modal $1.000, batas rugi 1%, stop 2% dari entry, jadi ukurannya $500. Leverage hanya mengubah modal yang terpakai, bukan kerugian saat kena stop.",
    "Tekan Pantau posisi ini untuk menyimpannya. Selama halaman terbuka, HALVER mengecek ulang dan memberi tanda kalau stop atau target tersentuh, peluang kena stop naik 10 poin atau lebih, likuidasi mendekat, atau ada rilis besar dalam 24 jam.",
    "Tanpa akun, posisi dan tebakan hanya tersimpan di browser yang kamu pakai. Dengan akun, daftarnya sama di semua perangkat, dan akun bisa dihapus kapan saja.",
  ] },
  { key: "disiplin", title: "Rem harian, risiko gabungan, dan kebiasaan", blocks: [
    "Ketiganya ada di tab Posisi.",
    { table: [["Rem harian", "Tentukan rugi paling banyak dalam persen modal dan jumlah trade sehari. Setelah tercapai, HALVER memberi peringatan dan bertanya lagi sebelum posisi baru dipantau. Yang dihitung hanya posisi yang kamu simpan dan tutup di HALVER, menurut hari di perangkatmu."], ["Risiko gabungan", "Posisi yang bergerak bareng sebenarnya satu taruhan besar. HALVER menjalankan posisimu di 250 hari bursa terakhir dan menghitung rugi rata-rata di sepersepuluh hari terburuk. Angka posisi sebenarnya dihitung dari seberapa jauh semuanya saling meredam."], ["Tutup posisi", "Tulis harga keluarnya, dan hasilnya tercatat. Tanda × di daftar menghapus posisi tanpa mencatat."], ["Kebiasaanmu", "Hasilmu dipecah dua kelompok, misalnya dibuka sebelum rilis besar atau tidak. Baru muncul setelah ada 5 hasil di tiap kelompok. Rata-ratanya diukur terhadap rugi yang direncanakan: −1x berarti kena stop."]] },
    "Hasil dicatat olehmu sendiri dan tidak termasuk fee. Dengan sedikit data, perbedaannya bisa kebetulan.",
  ] },
  { key: "bingung", title: "Lagi bingung?", blocks: [
    "HALVER menjumlahkan tanda bahaya dari rencanamu:",
    { table: [["3 poin", "FOMC atau CPI rilis di dalam waktu tahan, atau peluang likuidasi 8% ke atas."], ["2 poin", "Volatilitas di atas 1,5x normal."], ["1 poin", "Volatilitas di atas 1,15x, rilis NFP atau PPI, peluang likuidasi 3% ke atas, jam ramai, tembusan yang rawan jebakan, atau arah yang melawan rencanamu."]] },
    "0 poin berarti tenang, 1 sampai 2 berarti kecilkan ukuran, 3 ke atas berarti mending tunggu. Batas poin ini aturan HALVER sendiri, belum diuji ke hasil trading.",
  ] },
  { key: "investor", title: "Mode Investor", blocks: [
    "HALVER mencoba semua hari di masa lalu sebagai hari beli, lalu melihat hasilnya setelah 3 bulan sampai 3 tahun. Angka di atas kapsul adalah berapa persen yang berakhir untung.",
    { table: [["Beli sekali", "Semua uang masuk di hari pertama."], ["Cicil bulanan", "Jumlah yang sama tiap bulan selama jangka itu."], ["Sempat minus", "Titik terdalam di tengah jalan, untuk kasus yang tengah."], ["Kondisi mirip sekarang", "Hanya hari beli saat jarak harga dari puncaknya mirip hari ini, selisih maksimal 10 poin."]] },
    "Hati-hati dengan angka jangka panjang. Hari beli yang berdekatan hampir sama hasilnya, jadi ribuan hari bisa berarti hanya beberapa periode yang benar-benar terpisah. Jumlahnya selalu ditulis. BTC, ETH, SOL, dan BNB juga koin yang bertahan; banyak koin lain tidak.",
  ] },
  { key: "cuaca", title: "Cuaca market", blocks: [
    { table: [["Tenang", "Volatilitas di bawah 0,85x normal setahun."], ["Normal", "0,85x sampai 1,15x."], ["Berangin", "1,15x sampai 1,6x, atau ada FOMC atau CPI dalam 24 jam."], ["Badai", "Di atas 1,6x, atau berangin ditambah FOMC atau CPI."]] },
    "Batang jam menunjukkan jam berapa BTC biasanya bergerak paling besar, dari riwayat beberapa tahun. Hari kerja dan akhir pekan dihitung terpisah.",
  ] },
  { key: "peluang", title: "Dari mana angka peluang itu", blocks: [
    "HALVER mengambil semua candle beberapa tahun terakhir, lalu menghitung seberapa sering harga menyentuh jarak tertentu dalam 24 jam, 3 hari, dan 7 hari. Jaraknya diukur relatif ke volatilitas saat itu, jadi hasilnya bisa dipakai di hari tenang maupun hari liar.",
    "Volatilitas sekarang digabung dari tiga bacaan: beberapa hari terakhir, 30 hari, dan setahun. Kalau ada CPI, FOMC, atau PPI di dalam jangka yang kamu pilih, jaraknya dilebarkan sesuai guncangan rilis itu di masa lalu.",
    "Setiap angka diuji dengan cara yang adil: untuk menjawab satu hari di masa lalu, HALVER hanya boleh memakai data sebelum hari itu. Hasilnya ada di tab Rekam jejak.",
  ] },
  { key: "arah", title: "Arah 4 dan 24 jam", blocks: [
    "Untuk 4 jam, bacaannya satu: gerakan 4 jam terakhir. Setelah bergerak searah, harga sedikit lebih sering berbalik. Untuk BTC, arahnya tepat 53,4% dari 5.726 kali uji. Bacaan ini hanya dipakai pada koin yang lolos ujinya sendiri; yang tidak lolos memakai riwayat. Ukuran gerakan 4 jam juga disesuaikan dengan jam, karena sesi Amerika jauh lebih ramai daripada akhir pekan.",
    "Untuk BTC, ETH, SOL, dan BNB, HALVER menghitung peluang harga lebih tinggi 24 jam lagi dari sembilan bacaan: tren, momentum, posisi di rentang 30 hari, pembeli agresif, kekuatan relatif, dolar, Nasdaq, dan yield. Batang di sebelah tiap alasan menunjukkan ke mana dan seberapa kuat bacaan itu mendorong.",
    "Arah jangka pendek sangat sulit ditebak. Waktu diuji, arahnya benar sedikit di atas 50%, hampir seperti lempar koin. Hal yang sama berlaku untuk aturan tren di jangka 7 dan 30 hari. Karena itu peluang naik dan turunnya sering dekat 50%, dan angka akurasinya selalu ditulis apa adanya. Pakai arah sebagai konteks, bukan alasan masuk.",
    "Yang bisa diandalkan adalah besarnya gerakan: peluang tiap zona dan rentang 8 dari 10.",
    "Aset lain, dan jangka 3 serta 7 hari di semua aset, memakai cara di bagian Prediksi.",
  ] },
  { key: "prediksi", title: "Prediksi dan riwayatnya", blocks: [
    "Semua aset punya prediksi 1, 3, dan 7 hari. Aset yang tutup di akhir pekan dihitung 1, 3, dan 5 hari bursa. Isinya arah dengan peluangnya, rentang harga yang memuat 8 dari 10 kejadian, dan alasannya.",
    { table: [["Makro", "Perubahan 5 sesi terakhir dari dolar AS (DXY), yield obligasi AS 10 tahun, Nasdaq, dan VIX, ukuran rasa takut market."], ["Chart dan harga", "Pola di chart, tren, momentum, posisi di rentang 30 hari, dan untuk koin juga pembeli agresif serta kekuatan relatif."], ["Rilis di jangka ini", "CPI, FOMC, NFP, atau PPI yang jatuh sebelum prediksinya selesai. Rentangnya dilebarkan."]] },
    "Titik awalnya adalah seberapa sering aset itu naik di masa lalu. Tiap bacaan hanya boleh menggeser angka itu sejauh yang terbukti membantu waktu diuji. Kalau batangnya kosong, bacaannya sudah dicek tapi belum terbukti berguna.",
    { table: [["Kotak", "Satu prediksi. Tingginya rentang harga yang diberikan, lebarnya jangka waktunya. Garisnya harga asli. Emas berarti harga berakhir di dalam, merah berarti keluar."], ["Segitiga", "Arah yang disebut, ke atas atau ke bawah. Hijau berarti tepat, merah berarti meleset, abu-abu berarti peluangnya seimbang dan tidak dihitung. Kalau warna chart kamu ganti, warna naik berarti tepat dan warna turun berarti meleset."], ["Titik emas di tabel", "Prediksi yang dicatat saat dibuat dan tidak pernah diubah. Yang lain dihitung ulang, arahnya hanya memakai data sebelum tanggal itu."]] },
    "Rentangnya bisa diandalkan: masuk sekitar 8 dari 10 kali di semua aset. Ada juga rentang yang lebih lebar, 9 dari 10. Arahnya jauh lebih sulit. Waktu diuji hasilnya antara sekitar 43% dan 57%. Karena itu HALVER hanya menyebut arah kalau peluangnya condong minimal 52% dan condong seperti itu terbukti tepat lebih dari 52% waktu diuji, termasuk dalam dua tahun terakhir ujinya. Selain itu tulisannya Belum ada arah. Untuk aset yang memang cenderung naik seperti S&P 500, hasilnya sama saja dengan selalu menebak naik. Pakai rentangnya untuk mengatur stop dan target, arahnya sebagai konteks.",
    "Hasilnya bisa dibagikan sebagai gambar lewat tombol Bagikan hasilnya. Yang meleset ikut ditampilkan.",
  ] },
  { key: "duel", title: "Kamu vs HALVER", blocks: [
    "Di tab Prediksi kamu bisa menebak sendiri: harga satu hari lagi lebih tinggi atau lebih rendah dari sekarang. Tebakanmu dicatat bersama arah HALVER saat itu. Satu tebakan berjalan per aset, dan tidak bisa diubah setelah dikirim.",
    "Keduanya dinilai dengan dua harga yang sama: harga waktu kamu menebak dan harga satu hari setelahnya. Aset yang tutup di akhir pekan memakai hari bursa. Kalau harganya tidak bergerak, tebakannya tidak dihitung. TOTAL2 dan TOTAL3 tidak ikut karena tidak punya harga per menit.",
    { table: [["Waktu beda pendapat", "Hanya tebakan yang arahnya berlawanan dengan HALVER. Di sini terlihat siapa yang lebih sering tepat."], ["Rasa yakinmu", "Seberapa sering kamu tepat waktu ragu, lumayan, dan yakin. Garis di tengah batang adalah 50%."]] },
    "Arah harian susah ditebak siapa pun, termasuk HALVER. Gunanya mengenali kebiasaanmu sendiri, bukan sinyal untuk masuk posisi. Skornya hanya kamu yang lihat.",
  ] },
  { key: "notifikasi", title: "Notifikasi", blocks: [
    "Tombol lonceng di atas chart menyalakan notifikasi di browser yang sedang dipakai. Tidak perlu akun, dan setiap perangkat diatur sendiri.",
    { table: [["Posisi yang dipantau", "Saat harga sudah menempuh 75% jarak dari entry ke stop, menyentuh stop, atau menyentuh target."], ["Rilis besar", "Satu jam sebelum CPI, FOMC, NFP, dan PPI. ECB dan BoE juga, kalau kamu memantau posisi yang terkait."], ["Arah berubah", "Saat aset yang kamu ikuti pindah antara Bullish, Netral, dan Bearish. Harus lewat batasnya dengan jelas, dan paling banyak sekali dalam 20 jam per aset."], ["Pola chart tembus", "Saat candle ditutup di luar polanya, untuk aset yang kamu pilih."], ["Hasil tebakan", "Saat tebakanmu di Kamu vs HALVER selesai."], ["Brief pagi", "Sekali sehari jam 07.00 WIB: harga dan rentang hari ini untuk aset pertama yang kamu pilih, rilis besar dalam 24 jam, dan jumlah posisi yang dipantau."], ["Rapor mingguan", "Minggu jam 19.00 WIB: rilis minggu depan dan ajakan melihat hasilmu."]] },
    "Harga dicek tiap 5 menit. Untuk BTC, ETH, SOL, dan BNB, sentuhan singkat di antara dua pengecekan ikut terbaca. Untuk aset lain bisa terlewat. Tetap pasang stop di exchange atau broker kamu.",
    "Di iPhone dan iPad, pasang dulu HALVER di Layar Utama lewat tombol Bagikan di Safari, lalu nyalakan dari sana. Perlu versi 16.4 ke atas.",
  ] },
  { key: "pola", title: "Pola di chart", blocks: [
    "HALVER mencari 14 pola: triangle, wedge, channel, range, flag, double top dan bottom, serta head and shoulders. Koin dibaca di 4H, aset lain di 1D. Puncak dan dasar baru dihitung setelah tiga candle sesudahnya selesai, jadi polanya tidak berubah belakangan.",
    { table: [["Tembus atas atau bawah dulu", "Peluang harga ditutup di luar salah satu garis lebih dulu, dari jarak ke tiap garis dan hasil pola yang sama di masa lalu."], ["Pola ini sebelumnya", "Berapa kali pola itu muncul di aset sejenis, dan berapa persen yang tembus ke atas."], ["Belum ada pola jelas", "Garisnya belum rapi. Yang ditampilkan resistance dan support terdekat."]] },
    "Peluang tembusnya tepat sekitar 6 dari 10, terutama karena level yang lebih dekat biasanya kena duluan. Nama polanya sendiri hampir tidak menambah ketepatan: arah menurut buku tepat 54% di 2.048 pola forex dan emas. Pakai polanya untuk tahu level mana yang penting.",
  ] },
  { key: "jebakan", title: "Asli atau jebakan", blocks: [
    "Tembusan dihitung saat candle 4 jam ditutup di luar harga tertinggi atau terendah 3 hari. HALVER lalu memberi peluang apakah harga masih di luar level itu 24 jam kemudian, dari lima hal:",
    { table: [["Jarak tembus", "Tembus tipis lebih sering ditarik balik. Ini faktor paling kuat."], ["Volume", "Naik tanpa volume sering hanya menyapu stop order."], ["Pembeli atau penjual agresif", "Siapa yang rela membeli atau menjual di harga pasar, dari data transaksi Binance."], ["Penutupan candle", "Ditutup dekat ujung lebih kuat daripada menyisakan ekor panjang."], ["Gerakan sebelumnya", "Seberapa jauh harga sudah lari dalam 24 jam."]] },
    { table: [["65% ke atas", "Cenderung asli."], ["50% sampai 65%", "Belum meyakinkan."], ["Di bawah 50%", "Rawan jebakan."]] },
    "Bertahan artinya harga masih di luar level, bukan jaminan untung. Cek ini hanya ada untuk BTC, ETH, SOL, dan BNB karena butuh data pembeli dan penjual agresif.",
  ] },
  { key: "kalender", title: "Kalender Event", blocks: [
    "Kalender memuat jadwal resmi rilis data AS dan keputusan suku bunga The Fed, ECB, BoE, BoJ, dan BI. Merah berarti dampak tinggi, kuning berarti waspada.",
    { table: [["Pita 35 hari", "Geser untuk melihat event tiap tanggal dalam lima minggu ke depan."], ["Putar reaksinya", "Gerak BTC 24 jam setelah lima rilis terakhir, untuk CPI, PPI, NFP, dan FOMC. Geser grafiknya untuk melihat jam tertentu. Skalanya mengikuti rilis yang dipilih."], ["Posisi kamu sekarang", "Pilih Tanpa posisi, Long, atau Short, dan sarannya ikut berganti. Untuk CPI, PPI, NFP, dan FOMC, Long dan Short juga menjalankan posisimu di semua rilis sebelumnya: berapa kali stop kena, berapa kali target, dan jarak stop yang bertahan di 8 dari 10 rilis."], ["Simpan ke kalender HP", "Menambahkan event itu ke kalender di perangkatmu."]] },
    "Tanggalnya mengikuti hari di tempat rilisnya. Keputusan FOMC jam 14.00 di New York berarti dini hari berikutnya di Indonesia, dan jam WIB-nya selalu ditulis.",
  ] },
  { key: "event", title: "CPI, FOMC, NFP, dan PPI", blocks: [
    "Arah setelah rilis tidak bisa diketahui dari grafik sebelum rilis. HALVER sudah mengujinya ke 170 rilis sejak 2023: naik dan turunnya hampir imbang, dan tren sebelum rilis tidak membantu menebak.",
    "Yang bisa disiapkan adalah besarnya guncangan. Batang di tab Event menunjukkan berapa kali lipat gerakan BTC dibanding hari biasa di jam yang sama. Baris di bawahnya menunjukkan bagaimana peluang stop yang sama berubah di hari rilis, dan berapa jarak yang diperlukan supaya risikonya tetap sama.",
    "Skenario hasil menjelaskan reaksi yang masuk akal kalau angkanya di bawah, sesuai, atau di atas perkiraan. Itu peta, bukan prediksi hasil rilis.",
    "Selama 60 menit setelah rilis, HALVER membaca reaksi dalam empat tahap: sebelum, reaksi awal, apakah bertahan, dan apakah aset lain ikut.",
  ] },
  { key: "market", title: "Berita dan kondisi market", blocks: [
    { table: [["Skor berita", "Dampak dari 10. Hanya berita 36 jam terakhir dengan skor 7 ke atas yang tampil."], ["Skor keyakinan", "Seberapa banyak data mendukung setup yang jelas, 0 sampai 100. Di bawah 60 artinya belum ada."], ["Tiga reaksi", "Perkiraan dari kondisi market sekarang. Bagian ini belum diuji ke data historis."], ["Likuiditas", "Level tempat banyak stop order kemungkinan berkumpul, dihitung dari harga tertinggi dan terendah yang berdekatan."], ["Sektor", "Kelompok koin, perubahan 24 jam, dan berapa persen anggotanya yang naik."], ["Syarat entry", "Daftar kondisi yang sudah terpenuhi."]] },
  ] },
  { key: "bukti", title: "Membaca rekam jejak", blocks: [
    { table: [["Harian", "Rentang yang seharusnya diberikan HALVER di awal tiap hari, dan di mana harga berakhir. Tujuh titik adalah tujuh hari terakhir."], ["Risiko", "Batang abu-abu: peluang yang disebut HALVER. Batang emas: yang benar-benar terjadi. Makin sejajar, makin jujur angkanya."], ["Rentang & arah", "60 hari terakhir. Batang adalah rentang yang diberikan, titik adalah harga akhirnya. Titik merah artinya meleset."], ["Tayang asli", "Prediksi yang benar-benar tayang di situs ini. Dicatat sebelum hasilnya diketahui dan tidak pernah diubah."]] },
    "Contoh: kalau HALVER bilang 30%, seharusnya itu terjadi sekitar 3 dari 10 kali. Selisih rata-rata 1 poin berarti kenyataannya antara 29% dan 31%.",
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
      ["Tanpa akun", "Posisi, tebakan, hasil, rem harian, warna, dan bahasa hanya tersimpan di browsermu. Hapus data situs di browser untuk menghilangkannya."],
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
      ["Is this real or a trap?", "The chance that a breakout holds for 24 hours."],
      ["CPI or FOMC is close, now what?", "How hard the shock usually is, and how much room the stop needs."],
      ["Can I trust the numbers?", "All of them are tested on the past, and the gap is shown in the Track record tab."],
    ] },
  ] },
  { key: "mulai", title: "Reading the Data page", blocks: [
    { table: [
      ["Price row", "Fourteen assets in three groups: Crypto, Forex and Indices. Pick one and the whole page follows. The 10-year yield under Indices is for reference."],
      ["Chart, left", "Price that already happened. The dotted upright line is now."],
      ["Capsules, right", "Each capsule is one step ahead in time. The pale part is the price range that holds 8 out of 10 outcomes, true to the price scale. The solid part shows the lean: when a rise is likelier the green grows and the red shrinks, and the other way round. The difference is drawn 8 times larger so it can be seen, so read the percentages too. Touch the chart anywhere to see the chance of getting there."],
      ["Side panel", "The odds of a rise and a fall with their size. Choose Long or Short to check a position."],
      ["Touches", "The chance that price touches that distance at any moment within the horizon, even if it comes back. That is why it is higher than the chance of ending there."],
      ["Numbers under the chart", "Volatility, volume, taker buys, 7-day change and the next release."],
      ["Tabs below", "Predictions and their history, positions, traps, events, news, market weather and conditions, and the track record."],
      ["Trader or Investor", "Trader counts hours to days. Investor counts months to years."],
      ["Not sure?", "Three questions, then HALVER rates the conditions: calm, keep it small, or better to wait. The reasons are always listed."],
    ] },
    "4H, 1D, 3D and 1W above the chart are the time ahead. History below the chart sets how far back it shows. 4H covers crypto and XAU/USD.",
  ] },
  { key: "bias", title: "Bullish or bearish today", blocks: [
    "The top line reads the state of the asset you picked: Bullish, Bearish or Neutral, with a percentage. HALVER looks at up to 11 signs traders use and counts how many point up and how many point down. A neutral sign counts for half, and two neutral ones are always added so that the result never reads 100%.",
    { table: [["Short term", "The move over 24 hours and 7 days, price against its 20-day average, and aggressive buyers for coins."], ["Medium term", "The move over a month, price against its 50-day average, and whether highs and lows are rising or falling."], ["Macro", "The US dollar, the US 10-year yield, Nasdaq and VIX, by how they affect that asset. A rising dollar usually weighs on BTC and gold but lifts USD/JPY."], ["Long term", "Used in the Investor view: price against its 200-day average, the 50 against the 200-day average, the 3-month move and the place in the year's range."]] },
    "Bearish 64% means the signs lean 64% to the bearish side right now. It is not the chance that price falls tomorrow. The odds of a direction are on the chart and the Prediction tab, and they often sit near 50%. Inside the line you can see what came after days like this one.",
    "It tells you whether you are trading with or against the state of the market, and what changed since yesterday.",
  ] },
  { key: "hariini", title: "Trade today?", blocks: [
    "The second line above the chart answers one question for the asset you picked: is today a day to trade it. Press it to see why, the direction and conditions, and the size and stop if you trade anyway.",
    { table: [["Yes", "The day is expected to move no more than usual and no big release is due within 24 hours."], ["Yes, with care", "Expected to move 1 to 1.35x a usual day, or CPI, FOMC, NFP, PPI or a related central bank meeting falls within 24 hours."], ["Not now", "Expected to move 1.35x a usual day or more, or a big release is due within 3 hours or came out less than an hour ago."], ["Market closed", "Weekends and exchange holidays."], ["Enough for today", "The limit in your Daily brake has been reached. You set it yourself on the Positions tab."]] },
    "HALVER rates how risky the day is, not where price goes. That part can be estimated: days marked as rougher do turn wild more often. The test for each asset is inside the line, using only data known before each day began. It blends the last few days, 30 days and one year, so it can differ from Volatility under the chart, which looks at the last few days only.",
    "Yes does not mean a sure profit and Not now does not mean a sure loss. Not trading is a decision too.",
  ] },
  { key: "rencana", title: "Plan for today", blocks: [
    "The Plan tab writes down what to wait for today before it happens: the levels above and below the price, and what it means if one of them breaks.",
    { table: [["Gold band", "Where 8 in 10 days end."], ["Touched", "The chance that price touches the level within 24 hours."], ["Aim", "The next level far enough away to be worth the risk, or the edge of a three-day move."], ["Wrong if", "The price that proves the idea wrong. That distance survives one day 8 times out of 10."], ["Reward against risk", "Distance to the aim divided by the distance to being wrong. Below 1x is not worth it."], ["Still beyond it a day later", "Of all past breaks of the nearest level, how many still held a day later."]] },
    "Levels are the turning points of the last 120 candles: 4H candles for crypto, 1D candles for the rest. The plan does not guess which side breaks first. From three hours before to one hour after a big release it says to wait.",
  ] },
  { key: "peta", title: "Map of all assets", blocks: [
    "The Map tab puts every asset on one screen: which way it leans, whether that changed since yesterday, and whether today suits trading it. In the Investor view the last column shows cheap or expensive. Tap a row to open that asset.",
  ] },
  { key: "murah", title: "Cheap or expensive", blocks: [
    "In the Investor view each asset is scored 0 to 100 against its own past. The score is the average of three ranks: price against its 200-day average, against its two-year average, and its distance from the highest peak.",
    { table: [["0 – 19", "Very cheap"], ["20 – 39", "Cheap"], ["40 – 59", "Fair"], ["60 – 79", "Expensive"], ["80 – 100", "Very expensive"]] },
    "Cheap does not mean it must rise. The table shows what the year after such days brought, and for some assets buying cheap did not pay better. Separate years counts how often the condition really occurred. The smaller that number, the weaker the evidence.",
  ] },
  { key: "cicil", title: "Monthly plan", blocks: [
    "Fill in a monthly budget, how long, and the day. HALVER works out the amount for the next buying day and shows what the same plan did in the past. The calendar button adds a monthly reminder to your phone.",
    "With More when cheap switched on, the amount is 1.5x the budget when very cheap, 1.25x when cheap, 1x when fair, 0.75x when expensive and 0.5x when very expensive. HALVER also shows whether that really helped in testing. The plan is kept in your browser only.",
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
    { table: [["Below 12%", "The stop has plenty of room."], ["12% to 32%", "A fair distance."], ["32% to 50%", "A bit close. An ordinary move can reach it."], ["Above 50%", "Too close. Hit more often than not."]] },
    "A wider stop is not simply better. When you move it away, the position has to shrink to keep the same maximum loss.",
  ] },
  { key: "ukuran", title: "Sizing and watching a position", blocks: [
    "In the Positions tab, enter your capital and the most you accept to lose on a trade. Position size = that loss divided by the stop distance. With $1,000, a 1% limit and a stop 2% away, the size is $500. Leverage only changes the margin used, not the loss when the stop is hit.",
    "Press Watch this position to save it. While the page is open HALVER rechecks it and flags a touched stop or target, a stop chance that rose by 10 points or more, liquidation coming close, or a big release within 24 hours.",
    "Without an account, positions and guesses are kept only in the browser you use. With an account the list is the same on every device, and you can delete the account at any time.",
  ] },
  { key: "disiplin", title: "Daily brake, combined risk and habits", blocks: [
    "All three are in the Positions tab.",
    { table: [["Daily brake", "Set the most you allow to lose, as a percentage of your capital, and the most trades in a day. Once reached, HALVER warns you and asks again before it watches a new position. It counts only positions you save and close in HALVER, by the day on your device."], ["Combined risk", "Positions that move together are really one large bet. HALVER runs your positions through the last 250 trading days and gives the average loss over the worst tenth. The number of separate bets follows from how much they cushion each other."], ["Close position", "Enter the exit price and the result is written down. The × in the list removes a position without recording it."], ["Your habits", "Your results are split in two groups, such as opened before a big release or not. They appear once each group has 5 results. Averages are measured in planned losses: −1x means the stop was hit."]] },
    "You record the results yourself, and fees are not included. With little data, a difference can be luck.",
  ] },
  { key: "bingung", title: "Not sure?", blocks: [
    "HALVER adds up the warning signs in your plan:",
    { table: [["3 points", "FOMC or CPI comes out while you hold, or the chance of liquidation is 8% or more."], ["2 points", "Volatility above 1.5x normal."], ["1 point", "Volatility above 1.15x, an NFP or PPI release, a 3% or higher chance of liquidation, lively hours, a breakout that looks like a trap, or odds against your plan."]] },
    "0 points means calm, 1 to 2 means keep it small, 3 or more means better to wait. These limits are HALVER's own rule and have not been tested on trading results.",
  ] },
  { key: "investor", title: "Investor view", blocks: [
    "HALVER takes every past day as a buying day and looks at the result 3 months to 3 years later. The number above a capsule is the share that ended in profit.",
    { table: [["All at once", "All the money goes in on day one."], ["Monthly", "The same amount every month over that period."], ["Deepest dip", "The lowest point on the way, for the middle case."], ["Starts like today", "Only days when price was about as far below its peak as now, within 10 points."]] },
    "Be careful with long periods. Neighbouring buying days end almost the same, so thousands of days can mean only a few separate periods. That count is always shown. BTC, ETH, SOL and BNB are also coins that survived; many did not.",
  ] },
  { key: "cuaca", title: "Market weather", blocks: [
    { table: [["Calm", "Volatility below 0.85x of its year."], ["Normal", "0.85x to 1.15x."], ["Windy", "1.15x to 1.6x, or FOMC or CPI within 24 hours."], ["Stormy", "Above 1.6x, or windy with FOMC or CPI ahead."]] },
    "The hour bars show when BTC usually moves most, from several years of history. Weekdays and weekends are counted apart.",
  ] },
  { key: "peluang", title: "Where the chances come from", blocks: [
    "HALVER takes every candle of the past years and counts how often price touched a given distance within 24 hours, 3 days and 7 days. Distance is measured against volatility at that moment, so the result holds on calm and on wild days.",
    "Current volatility blends three readings: the last few days, 30 days and one year. When CPI, FOMC or PPI falls inside your horizon, the range is widened by how hard that release hit in the past.",
    "Every number is tested fairly: to answer for a past day, HALVER may only use data from before that day. The results are in the Track record tab.",
  ] },
  { key: "arah", title: "4-hour and 24-hour direction", blocks: [
    "For 4 hours there is one reading: the move of the last 4 hours. After a move, price turns around slightly more often than it carries on. For BTC the direction was right 53.4% of 5,726 times. It is used only for coins where it passed its own test; the others use history. The size of a 4-hour move also follows the clock, because the US session is far livelier than a weekend.",
    "For BTC, ETH, SOL and BNB, HALVER estimates the chance that price is higher 24 hours from now, from nine readings: trend, momentum, place in the 30-day range, taker buys, relative strength, the dollar, Nasdaq and yields. The bar beside each reason shows which way it pushes and how hard.",
    "Short-term direction is very hard to call. In testing it was right only slightly more than 50% of the time, close to a coin flip. The same went for trend rules over 7 and 30 days. That is why the odds often sit near 50%, and the real accuracy is always printed. Use direction as context, not as a reason to enter.",
    "The size of the move is the dependable part: the chance of each zone and the 8-in-10 range.",
    "Other assets, and the 3-day and 7-day spans of every asset, work as described under Predictions.",
  ] },
  { key: "prediksi", title: "Predictions and their history", blocks: [
    "Every asset has a prediction for 1, 3 and 7 days. Markets that close count 1, 3 and 5 trading days. Each one gives a direction with its chance, the price range that holds 8 out of 10 outcomes, and the reasons.",
    { table: [["Macro", "The change over the last 5 sessions of the US dollar (DXY), the US 10-year yield, Nasdaq and VIX, the market's fear gauge."], ["Chart and price", "Chart patterns, trend, momentum, place in the 30-day range, and for coins also taker buys and relative strength."], ["Releases on the way", "CPI, FOMC, NFP or PPI due before the prediction ends. The range is widened."]] },
    "The starting point is how often the asset rose in the past. A reading may move that number only as far as it proved to help in testing. An empty bar means it was checked but has not proven useful.",
    { table: [["Block", "One prediction. Its height is the range that was given, its width the span. The line is the real price. Gold means price ended inside, red means outside."], ["Triangle", "The named direction, up or down. Green means right, red means wrong, grey means the odds were balanced and it is not counted. With your own chart colours, the up colour means right and the down colour wrong."], ["Gold dot in the table", "Written down when the prediction was made and never changed. The others are worked out afterwards, with the direction using only earlier data."]] },
    "The range is dependable: about 8 out of 10 end inside, for every asset. There is also a wider range, 9 out of 10. Direction is far harder. In testing it landed between about 43% and 57%. So HALVER names a side only when the odds lean to at least 52% and leaning like that was right more than 52% of the time in testing, the last two years of the test included. Otherwise it says No clear side. For assets that tend to rise, like the S&P 500, the result equals always guessing up. Use the range for your stop and target, and the direction as context.",
    "Share the results turns them into an image. The misses are on it as well.",
  ] },
  { key: "duel", title: "You vs HALVER", blocks: [
    "On the Prediction tab you can make your own guess: will price be higher or lower one day from now? It is kept next to the direction HALVER gave at that moment. One running guess per asset, and it cannot be changed once it is in.",
    "Both are judged by the same two prices: the one when you guessed and the one a day later. Markets that close at the weekend use trading days. If price did not move, the guess does not count. TOTAL2 and TOTAL3 are left out because they have no price by the minute.",
    { table: [["When you disagreed", "Only guesses where you and HALVER named opposite sides. This shows who is right more often."], ["How sure you were", "How often you were right when unsure, leaning and sure. The line in the middle of the bar is 50%."]] },
    "Daily direction is hard for anyone, HALVER included. This is for getting to know your own habits, not a signal to open a position. Only you can see your score.",
  ] },
  { key: "notifikasi", title: "Alerts", blocks: [
    "The bell above the chart switches alerts on in the browser you are using. No account needed, and each device has its own settings.",
    { table: [["Watched positions", "When price has covered 75% of the way from the entry to the stop, touches the stop, or touches the target."], ["Big releases", "One hour before CPI, FOMC, NFP and PPI. Also the ECB and BoE, when you watch a position they affect."], ["Direction turns", "When an asset you follow moves between Bullish, Neutral and Bearish. It has to pass the line clearly, and at most once in 20 hours per asset."], ["Chart pattern breaks", "When a candle closes outside the pattern, for the assets you pick."], ["Guess results", "When a guess in You vs HALVER is over."], ["Morning brief", "Once a day at 07:00 Jakarta time: price and today's range for the first asset you picked, big releases within 24 hours, and how many positions are watched."], ["Weekly review", "Sundays at 19:00 Jakarta time: next week's releases and a nudge to look at your results."]] },
    "Prices are checked every 5 minutes. For BTC, ETH, SOL and BNB, a short touch between two checks is seen as well. For other assets it can be missed. Always keep a stop at your exchange or broker.",
    "On iPhone and iPad, first add HALVER to the Home Screen from Safari's Share button and switch alerts on there. Needs version 16.4 or later.",
  ] },
  { key: "pola", title: "Chart patterns", blocks: [
    "HALVER looks for 14 patterns: triangles, wedges, channels, ranges, flags, double tops and bottoms, and head and shoulders. Coins are read on 4H, other assets on 1D. A high or low counts only after the next three candles have closed, so a pattern does not change afterwards.",
    { table: [["Breaks up or down first", "The chance that price closes beyond one of the lines first, from the distance to each line and what the same pattern did before."], ["This pattern before", "How often it appeared in similar assets, and the share that broke upwards."], ["No clear pattern", "The lines do not hold yet. You see the nearest resistance and support."]] },
    "The break odds are right about 6 times in 10, mostly because the nearer level tends to be hit first. The name of the pattern adds almost nothing: the textbook side was right 54% of the time over 2,048 currency and gold patterns. Use a pattern to see which levels matter.",
  ] },
  { key: "jebakan", title: "Real or trap", blocks: [
    "A breakout counts when a 4-hour candle closes beyond the 3-day high or low. HALVER then gives the chance that price is still beyond that level 24 hours later, from five things:",
    { table: [["Distance", "Thin breaks get pulled back more often. This is the strongest factor."], ["Volume", "A move without volume often only sweeps stop orders."], ["Taker buys or sells", "Who is willing to trade at market price, from Binance trades."], ["Candle close", "A close near the extreme beats a long wick."], ["The move before", "How far price had already run in 24 hours."]] },
    { table: [["65% and up", "Looks real."], ["50% to 65%", "Not convincing yet."], ["Below 50%", "Likely a trap."]] },
    "Holding means price is still beyond the level. It does not guarantee a profit. The check covers BTC, ETH, SOL and BNB only, because it needs taker data.",
  ] },
  { key: "kalender", title: "Event Calendar", blocks: [
    "The calendar holds the official schedule of US data and of the rate decisions by the Fed, ECB, BoE, BoJ and Bank Indonesia. Red means high impact, yellow means caution.",
    { table: [["35-day ribbon", "Drag along it to see the events of the next five weeks."], ["Play the reaction", "How BTC moved in the 24 hours after the last five releases, for CPI, PPI, NFP and FOMC. Drag the chart to see a given hour. The scale follows the release you pick."], ["Your position now", "Choose No position, Long or Short, and the advice changes with it. For CPI, PPI, NFP and FOMC, Long and Short also run your position through every past release: how often the stop was hit, how often the target, and the stop distance that survived 8 of 10."], ["Add to phone calendar", "Adds the event to the calendar on your device."]] },
    "Dates follow the place of the release. An FOMC decision at 14:00 in New York is early the next morning in Indonesia, and the WIB time is always shown.",
  ] },
  { key: "event", title: "CPI, FOMC, NFP and PPI", blocks: [
    "The direction after a release cannot be read from the chart before it. HALVER tested this on 170 releases since 2023: ups and downs were almost even, and the trend before did not help.",
    "What you can prepare for is the size of the shock. The bars in the Event tab show how many times larger BTC's move was than on an ordinary day at the same hour. The rows below show how the chance of the same stop changes on release day, and the distance that keeps the risk equal.",
    "Outcome scenarios describe the reaction that would make sense for a number below, in line with or above expectations. They are a map, not a forecast of the number.",
    "For 60 minutes after a release HALVER reads the reaction in four phases: before, first reaction, whether it holds, and whether other assets follow.",
  ] },
  { key: "market", title: "News and market conditions", blocks: [
    { table: [["News score", "Impact out of 10. Only stories from the last 36 hours scoring 7 or more are shown."], ["Conviction score", "How much of the data supports a clear setup, 0 to 100. Below 60 means there is none yet."], ["Three reactions", "Estimated from current conditions. This part has not been tested on past data."], ["Liquidity", "Levels where many stop orders are likely waiting, from highs and lows that sit close together."], ["Sectors", "Groups of coins, their 24-hour change and the share of members that rose."], ["Entry checks", "Conditions that are met right now."]] },
  ] },
  { key: "bukti", title: "Reading the track record", blocks: [
    { table: [["Daily", "The range HALVER's method gave at the start of each day, and where price ended. The seven dots are the last seven days."], ["Risk", "Grey bar: the chance HALVER stated. Gold bar: what really happened. The more level they are, the more honest the numbers."], ["Range & direction", "The last 60 days. Each bar is the range given, each dot where price ended. A red dot is a miss."], ["Live", "Forecasts that were really shown on this site, saved before the outcome was known and never edited."]] },
    "For example: when HALVER says 30%, it should happen about 3 times out of 10. An average gap of 1 point means reality was between 29% and 31%.",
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
      ["Without an account", "Positions, guesses, results, the daily brake, colours and language stay in your browser only. Clear the site data in your browser to remove them."],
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
