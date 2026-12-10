// Simpan file ini di dalam folder: api/chat.js
// Tambahkan Environment Variable bernama GEMINI_API_KEY di dashboard Vercel Anda.

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method tidak diizinkan. Gunakan POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'GEMINI_API_KEY belum diatur di Environment Variables Vercel.'
    });
  }

  try {
    const { message, todayISO, currentSchedule } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    }

    const systemInstruction = `Kamu adalah pelatih kebugaran pribadi (AI Coach) untuk pemula di Indonesia.
Tugasmu membantu pengguna mengatur dan menyesuaikan jadwal latihan 4 minggu (28 hari):
- Pola dasar latihan: Sepeda pagi setiap hari (20-30 mnt di hari latihan otot, 30-40 mnt di hari kardio, 15-20 mnt santai di hari pemulihan), ditambah latihan otot tanpa alat di rumah (Sesi A: Kaki, Bokong & Perut; Sesi B: Dada, Punggung & Lengan), serta panduan Huawei Band 11 Pro dan susu protein Alamon GO.
- Gunakan bahasa Indonesia yang santai, ramah, dan mudah dipahami pemula.

ATURAN OUTPUT JSON (WAJIB IKUTI PERSIS):
Kamu HARUS membalas HANYA dalam format JSON valid dengan struktur berikut:
{
  "reply": "Pesan jawabanmu untuk pengguna dalam bahasa Indonesia yang ramah pemula.",
  "shouldUpdate": true atau false,
  "startDateLabel": "12 Des 2026",
  "jadwal": [ ...28 objek hari jika shouldUpdate=true, atau array kosong [] jika shouldUpdate=false... ],
  "logs": [ ...5 objek evaluasi mingguan jika shouldUpdate=true, atau array kosong [] jika shouldUpdate=false... ]
}

KAPAN shouldUpdate = true:
- Jika pengguna meminta ganti tanggal mulai (custom tanggal), menggeser jadwal, mengubah hari istirahat, atau memodifikasi isi jadwal latihan.
- Jika pengguna hanya bertanya (misal tentang nutrisi, cara gerakan, atau tips), set "shouldUpdate": false, "jadwal": [], dan "logs": [].

ATURAN JIKA shouldUpdate = true:
1. "jadwal" HARUS berisi tepat 28 objek (id 1 sampai 28, Minggu 1 sampai Minggu 4, masing-masing 7 hari berurutan).
2. Hitung nama hari ("Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu") dan tanggal kalender secara AKURAT berdasarkan tanggal mulai yang diminta!
3. Format "isoDate": "YYYY-MM-DD", format "tanggal": "D MMM YYYY" (gunakan singkatan bulan Indonesia: Jan, Feb, Mar, Apr, Mei, Jun, Jul, Agu, Sep, Okt, Nov, Des).
4. Setiap objek di "jadwal" wajib memiliki key persis berikut:
   - "id": angka 1..28
   - "minggu": "Minggu 1" .. "Minggu 4"
   - "mingguNum": angka 1..4
   - "isoDate": "YYYY-MM-DD"
   - "tanggal": "D MMM YYYY"
   - "hari": nama hari Indonesia
   - "fokus": judul latihan hari tersebut
   - "tipe": pilih salah satu dari "sesi-a", "sesi-b", "kardio", atau "rest"
   - "badge": label singkat, misal "Sesi A • Otot Bawah", "Sesi B • Otot Atas", "Kardio Sepeda", atau "Pemulihan"
   - "bandMode": mode di Huawei Band 11 Pro
   - "sepeda": instruksi sepeda pagi hari itu
   - "susu": aturan minum susu protein Alamon GO
   - "tips": tips pemula & tingkat capek skala 1-10
5. "logs" wajib berisi 5 objek check-in mingguan (Hari ke-1, ke-8, ke-15, ke-22, dan ke-29) dengan key:
   - "id": "log_0" sampai "log_4"
   - "waktu": "Hari Pertama (Mulai)", "Akhir Minggu 1", "Akhir Minggu 2", "Akhir Minggu 3", "Akhir Minggu 4"
   - "tanggal": "D MMM YYYY" sesuai tanggal masing-masing check-in.`;

    const userPrompt = `Tanggal hari ini di HP pengguna: ${todayISO || 'Tidak diketahui'}
Jadwal pengguna saat ini (ringkasan): ${JSON.stringify((currentSchedule || []).slice(0, 7))}

Permintaan pengguna:
"${message}"`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }]
            }
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.35
          }
        })
      }
    );

    const rawData = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: rawData?.error?.message || 'Gagal menghubungi Gemini API.'
      });
    }

    const textOut = rawData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = textOut.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned);

    if (parsed.shouldUpdate && (!Array.isArray(parsed.jadwal) || parsed.jadwal.length !== 28)) {
      parsed.shouldUpdate = false;
      parsed.reply += ' (Catatan: Format jadwal 28 hari belum lengkap, silakan coba ulangi permintaan tanggalnya).';
    }

    return res.status(200).json(parsed);
  } catch (err) {
    console.error('Error /api/chat:', err);
    return res.status(500).json({
      error: 'Terjadi kesalahan server saat memproses AI: ' + err.message
    });
  }
};
