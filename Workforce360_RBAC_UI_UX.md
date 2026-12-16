# Workforce 360 --- RBAC UI/UX Specification

**Dokumen:** Desain antarmuka Role-Based Access Control (RBAC)\
**Tahap:** Setelah desain UI utama aplikasi\
**Bahasa antarmuka:** Bahasa Indonesia\
**Role utama:** HR, Finance, Superadmin

------------------------------------------------------------------------

## 1. Tujuan

Dokumen ini menjadi acuan desain halaman pengelolaan akses pada
Workforce 360. UI harus membantu Superadmin mengelola role, permission,
pengguna, serta cakupan data yang dapat diakses setiap pengguna.

RBAC bukan hanya menyembunyikan menu. Antarmuka harus merepresentasikan
hak akses yang nantinya ditegakkan oleh backend.

## 2. Prinsip Desain

-   Gunakan gaya visual yang konsisten dengan dashboard utama Workforce
    360.
-   Gunakan desain enterprise SaaS yang bersih, profesional, dan mudah
    dipahami.
-   Gunakan light theme, warna navy/blue sebagai warna utama, serta
    aksen teal seperlunya.
-   Seluruh label, tombol, pesan, dan contoh data menggunakan Bahasa
    Indonesia.
-   Utamakan desktop, tetapi tetap responsif untuk tablet dan mobile.
-   Tampilkan status akses secara jelas; jangan mengandalkan warna saja.
-   Sediakan state loading, empty, error, success, dan confirmation.
-   Hindari menampilkan informasi sensitif kepada pengguna yang tidak
    memiliki izin.

## 3. Role Utama

### 3.1 HR

Mengelola proses sumber daya manusia, antara lain:

-   Data karyawan dan dokumen kepegawaian.
-   Struktur organisasi, jabatan, departemen, dan cabang.
-   Rekrutmen dan onboarding.
-   Absensi, jadwal kerja, cuti, dan lembur.
-   Kompensasi sebagai data referensi HR sesuai kebijakan.
-   Penilaian kinerja dan pelatihan.
-   Persiapan data payroll.

HR tidak otomatis memiliki akses untuk mengubah transaksi keuangan,
menyelesaikan pembayaran, atau mengelola role dan permission sistem.

### 3.2 Finance

Mengelola proses keuangan, antara lain:

-   Payroll dan perhitungan penggajian.
-   Anggaran dan pengeluaran.
-   Reimbursement.
-   Utang dan piutang.
-   Arus kas dan laporan keuangan.
-   Validasi serta proses pembayaran payroll.

Finance hanya dapat melihat data karyawan yang diperlukan untuk proses
keuangan, sesuai permission yang diberikan. Finance tidak dapat mengubah
profil, jabatan, absensi, atau struktur organisasi.

### 3.3 Superadmin

Memiliki akses administratif lintas modul:

-   Melihat dan mengelola modul HR, Finance, Operations, BI, dan Data
    Science.
-   Mengelola pengguna, role, dan permission.
-   Mengatur perusahaan, cabang, konfigurasi, dan integrasi.
-   Melihat audit log.
-   Mengatur cakupan akses data.

Akses Superadmin harus dilindungi dengan autentikasi kuat dan pencatatan
audit. Aksi sensitif tetap memerlukan konfirmasi dan, jika kebijakan
perusahaan mengharuskan, persetujuan tambahan.

## 4. Matriks Akses Tingkat Modul

Keterangan:

-   **Penuh:** dapat melihat dan mengelola fungsi modul sesuai
    permission rinci.
-   **Terbatas:** hanya dapat mengakses bagian yang relevan dengan
    tugasnya.
-   **Tidak ada:** modul tidak tersedia untuk role tersebut.

  -----------------------------------------------------------------------
  Modul             HR                Finance           Superadmin
  ----------------- ----------------- ----------------- -----------------
  Executive         Terbatas          Terbatas          Penuh
  Dashboard                                             

  Employee          Penuh             Terbatas          Penuh
  Management                                            

  Organization      Penuh             Terbatas          Penuh
  Management                                            

  Recruitment &     Penuh             Tidak ada         Penuh
  Onboarding                                            

  Attendance        Penuh             Terbatas          Penuh

  Shift &           Penuh             Terbatas          Penuh
  Scheduling                                            

  Leave Management  Penuh             Tidak ada         Penuh

  Payroll           Persiapan /       Penuh             Penuh
                    terbatas                            

  Compensation      Penuh sesuai      Terbatas          Penuh
                    kebijakan                           

  Budget Management Tidak ada         Penuh             Penuh

  Expense           Terbatas          Penuh             Penuh
  Management                                            

  Reimbursement     Pengajuan /       Penuh             Penuh
                    verifikasi                          
                    terbatas                            

  Financial         Tidak ada         Penuh             Penuh
  Reporting                                             

  Performance       Penuh             Terbatas          Penuh
  Management                                            

  Training &        Penuh             Tidak ada         Penuh
  Development                                           

  Operations        Terbatas          Terbatas          Penuh
  Management                                            

  Business          Terbatas          Terbatas          Penuh
  Intelligence                                          

  Data Science & AI Terbatas          Terbatas          Penuh

  Document          Berdasarkan       Berdasarkan       Penuh
  Management        dokumen HR        dokumen Finance   

  User Management   Tidak ada         Tidak ada         Penuh

  Role & Permission Tidak ada         Tidak ada         Penuh
  Management                                            

  System            Tidak ada         Tidak ada         Penuh
  Configuration                                         

  Audit Logs        Terbatas jika     Terbatas jika     Penuh
                    diizinkan         diizinkan         
  -----------------------------------------------------------------------

> Matriks ini adalah konfigurasi awal. Hak akses efektif harus
> ditentukan oleh permission rinci dan data scope, bukan hanya label
> Penuh/Terbatas.

## 5. Struktur Navigasi UI

Tambahkan menu **Pengaturan Akses** yang hanya terlihat oleh Superadmin:

1.  Ringkasan Akses
2.  Manajemen Pengguna
3.  Manajemen Role
4.  Matriks Permission
5.  Data Scope
6.  Riwayat Perubahan Akses

Pengguna HR dan Finance tidak melihat menu administrasi akses, kecuali
diberikan permission khusus oleh kebijakan sistem.

## 6. Halaman yang Harus Dirancang

### 6.1 Ringkasan Akses

Tampilkan:

-   Total pengguna aktif.
-   Total role.
-   Total permission.
-   Pengguna yang belum memiliki role.
-   Perubahan akses terbaru.
-   Peringatan akun atau permission berisiko.

Gunakan kartu ringkasan, tabel aktivitas terbaru, dan shortcut menuju
halaman pengelolaan.

### 6.2 Manajemen Pengguna

Kolom tabel:

-   Nama pengguna.
-   Email.
-   Role.
-   Perusahaan.
-   Cabang / departemen.
-   Status akun.
-   Terakhir login.
-   Aksi.

Fitur:

-   Cari pengguna.
-   Filter role, perusahaan, cabang, dan status.
-   Tambah pengguna.
-   Ubah role.
-   Atur data scope.
-   Aktifkan / nonaktifkan akun.
-   Lihat detail akses.

Jangan tampilkan password atau credential rahasia.

### 6.3 Manajemen Role

Buat kartu atau tabel untuk role HR, Finance, dan Superadmin. Setiap
role menampilkan:

-   Nama dan deskripsi role.
-   Jumlah pengguna.
-   Status role sistem.
-   Jumlah permission.
-   Tombol lihat detail.
-   Tombol atur permission.

Role bawaan sebaiknya tidak dapat dihapus sembarangan. Superadmin dapat
mengatur permission sesuai kebijakan.

### 6.4 Matriks Permission

Buat tabel dengan baris berupa modul/fitur dan kolom berupa role.

Permission granular:

-   Lihat.
-   Buat.
-   Ubah.
-   Hapus.
-   Ajukan.
-   Setujui.
-   Tolak.
-   Ekspor.
-   Proses / kelola.

Sediakan:

-   Pencarian permission.
-   Filter berdasarkan modul.
-   Expand/collapse per modul.
-   Indikator permission aktif.
-   Tombol simpan perubahan.
-   Tombol batalkan perubahan.
-   Konfirmasi sebelum menyimpan perubahan sensitif.

Jangan menganggap satu permission `manage` otomatis berarti seluruh aksi
aman. Tampilkan aksi yang diberikan secara eksplisit.

### 6.5 Pengaturan Data Scope

Tampilkan pilihan cakupan akses:

-   Seluruh perusahaan.
-   Perusahaan tertentu.
-   Cabang tertentu.
-   Departemen tertentu.
-   Data yang ditugaskan kepada pengguna.

Sediakan pemilihan perusahaan, cabang, dan departemen sesuai hierarki
organisasi. Tampilkan ringkasan cakupan sebelum disimpan.

### 6.6 Riwayat Perubahan Akses

Kolom:

-   Waktu.
-   Pelaku.
-   Pengguna atau role yang diubah.
-   Jenis perubahan.
-   Nilai sebelum.
-   Nilai sesudah.
-   Alasan perubahan.

Riwayat bersifat read-only dan tidak dapat dihapus melalui UI biasa.

### 6.7 Detail Role

Tampilkan tab:

-   Ringkasan.
-   Permission.
-   Pengguna.
-   Data Scope.
-   Riwayat perubahan.

## 7. Alur UI Utama

### Mengubah Permission

1.  Superadmin membuka Manajemen Role.
2.  Memilih HR atau Finance.
3.  Membuka Matriks Permission.
4.  Mengubah permission yang diperlukan.
5.  UI menampilkan ringkasan perubahan.
6.  Superadmin memasukkan alasan perubahan jika diwajibkan.
7.  Superadmin mengonfirmasi penyimpanan.
8.  UI menampilkan hasil dan waktu perubahan.

### Menetapkan Role Pengguna

1.  Superadmin membuka Manajemen Pengguna.
2.  Memilih pengguna.
3.  Menentukan role.
4.  Menentukan perusahaan dan data scope.
5.  UI menampilkan ringkasan akses.
6.  Superadmin menyimpan perubahan.

### Aksi Ditolak

Jika pengguna mencoba membuka fitur tanpa izin, tampilkan halaman atau
pesan **Akses Tidak Diizinkan**. Jangan membocorkan isi data yang tidak
boleh diakses.

## 8. Komponen dan State

Rancang komponen reusable:

-   RoleCard.
-   PermissionMatrix.
-   PermissionToggle.
-   UserAccessTable.
-   DataScopeSelector.
-   AccessSummary.
-   AuditLogTable.
-   ConfirmationDialog.
-   AccessDeniedState.
-   EmptyState, LoadingState, ErrorState.

Semua tombol dan kontrol harus memiliki state yang jelas. Untuk
prototype, interaksi boleh menggunakan data contoh, tetapi jangan
menyatakan bahwa prototype telah menerapkan keamanan backend.

## 9. Prompt untuk Stitch

Design the Role-Based Access Control (RBAC) section for Workforce 360,
an enterprise management and organizational intelligence platform.

Create a complete, consistent set of desktop-first responsive screens in
Indonesian:

1.  Access Overview dashboard.
2.  User Access Management.
3.  Role Management for HR, Finance, and Superadmin.
4.  Detailed Permission Matrix with granular actions.
5.  Data Scope Management by company, branch, and department.
6.  Role Detail page.
7.  Access Change Audit Log.
8.  Access Denied state.

Use a premium enterprise SaaS visual language consistent with the main
Workforce 360 application: light theme, deep navy and blue primary
colors, subtle teal accents, clean typography, structured tables, clear
status indicators, and restrained use of cards.

The Superadmin interface must make it clear that Superadmin can manage
all modules and access settings. HR and Finance interfaces must only
show the navigation and actions available to their permissions.

Use realistic Indonesian sample data. Include search, filters,
pagination, confirmation dialogs, validation messages, loading, empty,
success, and error states. Do not design a registration flow. Do not
expose passwords or secrets.

The result should be a coherent RBAC interface, not disconnected
dashboard mockups.
