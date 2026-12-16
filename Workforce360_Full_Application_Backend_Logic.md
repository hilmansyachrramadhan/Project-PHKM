# Workforce 360 --- Full Application Backend Logic & System Specification

**Dokumen:** Spesifikasi logika backend seluruh aplikasi\
**Produk:** Workforce 360 --- Workforce & Organizational Intelligence
Platform\
**Cakupan:** HR, Finance, Operations, Performance, Business
Intelligence, Data Science & AI, Documents & Workflow, serta Core
Platform\
**Status:** Blueprint teknis untuk perencanaan dan implementasi\
**Bahasa:** Indonesia

------------------------------------------------------------------------

# 1. Tujuan Dokumen

Dokumen ini menjadi acuan utama untuk membangun backend Workforce 360.
Isinya menjelaskan modul aplikasi, aturan bisnis, alur data, rancangan
database, API, proses integrasi, keamanan, Data Science, dan tahapan
implementasi.

Workforce 360 bukan sekadar aplikasi HRIS. Platform ini menggabungkan
pengelolaan tenaga kerja, keuangan, operasional, dan kecerdasan
organisasi dalam satu aplikasi yang dapat dikonfigurasi untuk berbagai
industri.

Backend harus dirancang agar: - Mendukung banyak perusahaan atau
tenant. - Dapat digunakan oleh berbagai industri tanpa hardcode aturan
bisnis tertentu. - Memisahkan data dan kewenangan setiap perusahaan. -
Menyediakan integrasi dengan sistem eksternal. - Menyimpan histori data
untuk analitik dan prediksi. - Memisahkan proses transaksi operasional
dari proses analitik berat. - Menyediakan audit trail untuk aktivitas
penting. - Menegakkan otorisasi di backend, bukan hanya di frontend.

## 1.1 Prinsip Desain

1.  **Modular:** setiap domain bisnis memiliki tanggung jawab dan batas
    yang jelas.
2.  **Configurable:** aturan, status, alur persetujuan, KPI, kalender,
    dan komponen gaji dapat dikonfigurasi.
3.  **Multi-tenant:** data tenant tidak boleh bocor ke tenant lain.
4.  **API-first:** frontend berkomunikasi dengan backend melalui API
    yang terdokumentasi.
5.  **Auditable:** perubahan data penting dapat ditelusuri.
6.  **Data-driven:** setiap metrik dan prediksi memiliki sumber dan
    periode data.
7.  **Human-in-the-loop:** rekomendasi AI tidak otomatis menjadi
    keputusan kepegawaian atau keuangan.
8.  **Secure by default:** prinsip least privilege, validasi
    server-side, dan pembatasan data.
9.  **Industry-aware:** template dapat disesuaikan dengan karakteristik
    industri.
10. **Maintainable:** hindari satu controller atau service raksasa yang
    mengelola seluruh domain.

------------------------------------------------------------------------

# 2. Gambaran Arsitektur Sistem

## 2.1 Arsitektur Tingkat Tinggi

``` text
Web / Mobile Client
        |
        v
API Gateway / Laravel API
        |
        +-- Authentication & Authorization
        +-- Tenant & Organization Context
        +-- HR Module
        +-- Finance Module
        +-- Operations Module
        +-- Performance Module
        +-- Documents & Workflow
        +-- Notification Module
        +-- Integration Module
        +-- Reporting API
        |
        +--------------------+
        |                    |
        v                    v
Operational Database     Queue / Scheduler
(MySQL / PostgreSQL)         |
                             +-- Notifications
                             +-- Payroll jobs
                             +-- Imports / exports
                             +-- Integration sync
                             +-- Analytics jobs
                             |
                             v
                       Data Platform
                       - Raw data
                       - Cleaned data
                       - Data warehouse
                       - Feature datasets
                       - Prediction results
                             |
                             v
                       Python Analytics Services
                       - Forecasting
                       - Classification
                       - Anomaly detection
                       - Clustering
                       - Optimization
                       - Model evaluation
                             |
                             v
                       Intelligence API
                             |
                             v
                       BI Dashboard / AI Data Analyst
```

## 2.2 Pemisahan Tanggung Jawab

### Application Backend

Menangani transaksi harian, validasi, workflow, otorisasi, dan
penyimpanan data operasional.

### Data Platform

Mengambil data dari aplikasi dan sistem eksternal, membersihkan,
menyatukan, menyimpan histori, dan menyiapkan dataset analitik.

### Data Science Service

Menjalankan proses training, evaluasi, forecasting, klasifikasi, deteksi
anomali, optimasi, dan inference.

### Frontend

Menampilkan data dan mengirim aksi melalui API. Frontend tidak boleh
menjadi sumber kebenaran untuk permission, perhitungan gaji, status
approval, atau hasil analitik.

## 2.3 Rekomendasi Teknologi Awal

Teknologi berikut merupakan rekomendasi, bukan ketentuan mutlak:

  -----------------------------------------------------------------------
  Area                                Rekomendasi
  ----------------------------------- -----------------------------------
  Backend API                         Laravel

  Operational Database                MySQL atau PostgreSQL

  Data Science                        Python

  Data Processing                     Pandas, NumPy, scikit-learn

  ML Model                            scikit-learn; XGBoost bila sesuai

  Queue                               Laravel Queue dengan Redis atau
                                      database queue pada tahap awal

  Cache                               Redis atau cache backend yang
                                      sesuai

  File Storage                        S3-compatible object storage atau
                                      storage privat

  Data Warehouse                      PostgreSQL pada tahap awal

  API Documentation                   OpenAPI

  Monitoring                          Application logs, metrics, error
                                      tracking

  Deployment                          Containerized deployment bila
                                      diperlukan
  -----------------------------------------------------------------------

Jangan menjalankan training model berat atau query analitik besar
langsung pada tabel transaksi produksi.

------------------------------------------------------------------------

# 3. Multi-Tenant dan Struktur Organisasi

## 3.1 Konsep Tenant

Tenant adalah batas organisasi atau perusahaan yang memiliki data dan
konfigurasi sendiri.

Contoh: - Perusahaan A memiliki beberapa cabang. - Rumah sakit B
memiliki beberapa unit layanan. - Instansi C memiliki beberapa biro dan
bagian. - Grup perusahaan dapat memiliki beberapa entitas legal jika
model bisnis mengharuskannya.

Tentukan sejak awal apakah satu tenant mewakili satu perusahaan, satu
grup, atau satu organisasi. Jangan mencampur ketiganya tanpa model
relasi yang jelas.

## 3.2 Struktur Organisasi

Struktur umum:

``` text
Tenant
  |
  +-- Legal Entity (opsional)
       |
       +-- Branch / Location
            |
            +-- Business Unit
                 |
                 +-- Department
                      |
                      +-- Position
                           |
                           +-- Employee Assignment
```

Struktur harus fleksibel. Tidak semua perusahaan membutuhkan seluruh
tingkat tersebut.

## 3.3 Aturan

-   Setiap data operasional harus memiliki `tenant_id`, secara langsung
    atau melalui relasi yang aman.
-   Pengguna dapat memiliki membership pada satu atau beberapa tenant.
-   Pengguna hanya dapat mengakses tenant yang menjadi keanggotaannya.
-   Akses ke tenant aktif harus diverifikasi oleh backend.
-   Jangan mempercayai `tenant_id` yang dikirim dari browser tanpa
    validasi membership.
-   Query list, detail, update, delete, export, dan download wajib
    menerapkan tenant scope.
-   Superadmin platform lintas tenant harus merupakan role khusus dan
    diaudit.

## 3.4 Struktur Organisasi Dinamis

Jangan hardcode nama departemen, jabatan, grade, atau level. Simpan
sebagai data konfigurasi tenant.

Sediakan: - Organization units. - Branches / locations. - Departments. -
Positions. - Job levels / grades. - Employment types. - Reporting
relationships. - Effective dates untuk perubahan struktur.

Perubahan jabatan atau departemen karyawan harus menyimpan histori
penugasan, bukan menimpa seluruh histori sebelumnya.

------------------------------------------------------------------------

# 4. Authentication, RBAC, dan Data Authorization

## 4.1 Authentication

Backend harus: 1. Memverifikasi identitas pengguna. 2. Memastikan akun
aktif. 3. Memverifikasi sesi atau token. 4. Menentukan tenant aktif dari
membership yang sah. 5. Memuat role dan permission dalam konteks tenant.
6. Menolak request jika autentikasi atau membership tidak valid.

Password harus disimpan menggunakan hashing yang aman. Jangan pernah
mengembalikan password hash, token rahasia, atau credential melalui API.

## 4.2 Role Awal

Role utama: - `hr` - `finance` - `superadmin`

Jika platform membutuhkan admin lintas tenant, pisahkan: -
`tenant_superadmin` - `platform_superadmin`

Jangan otomatis menyamakan administrator tenant dengan administrator
seluruh platform.

## 4.3 Permission

Gunakan format konsisten:

`<module>.<resource>.<action>`

Contoh: - `hr.employee.view` - `hr.employee.create` -
`hr.employee.update` - `hr.attendance.manage` -
`finance.payroll.calculate` - `finance.payroll.approve` -
`finance.payroll.pay` - `operations.inventory.manage` -
`analytics.dashboard.view` - `admin.role.manage`

Permission harus diperiksa di server pada setiap endpoint yang
dilindungi.

## 4.4 Data Scope

Permission menentukan aksi yang boleh dilakukan. Data scope menentukan
data yang dapat disentuh.

Jenis scope: - Tenant. - Legal entity. - Branch. - Department. -
Assigned records.

Contoh: - HR Cabang Jakarta dapat mengelola karyawan cabang Jakarta,
bukan cabang Bandung. - Finance hanya dapat melihat payroll tenant yang
menjadi kewenangannya. - Manager dapat melihat data anggota tim sesuai
struktur pelaporan dan kebijakan.

## 4.5 Matriks Akses Baseline

  Domain                    HR                        Finance                  Superadmin
  ------------------------- ------------------------- ------------------------ ------------
  Employee & Organization   Kelola                    Baca atribut terbatas    Kelola
  Recruitment & Training    Kelola                    Tidak ada                Kelola
  Attendance & Leave        Kelola                    Baca data relevan        Kelola
  Payroll                   Siapkan data HR           Kelola proses keuangan   Kelola
  Budget & Accounting       Tidak ada                 Kelola                   Kelola
  Operations                Terbatas sesuai tugas     Terbatas sesuai tugas    Kelola
  Performance               Kelola sesuai kebijakan   Baca metrik relevan      Kelola
  BI & Analytics            Sesuai izin               Sesuai izin              Kelola
  Users & Roles             Tidak ada                 Tidak ada                Kelola
  System Configuration      Tidak ada                 Tidak ada                Kelola

Matriks ini harus diterjemahkan menjadi permission granular dan data
scope. Label role saja tidak cukup.

------------------------------------------------------------------------

# 5. Modul Core Platform

## 5.1 Company & Tenant Management

Fungsi: - Membuat dan mengelola tenant. - Mengatur profil organisasi. -
Mengatur zona waktu, bahasa, mata uang, dan format tanggal. - Mengatur
tahun fiskal. - Mengatur kalender kerja dan hari libur. - Mengatur
konfigurasi industri. - Mengatur status tenant dan paket layanan jika
model bisnis SaaS memerlukannya.

Aturan: - Konfigurasi tenant tidak boleh memengaruhi tenant lain. -
Perubahan konfigurasi penting harus dicatat. - Data historis harus tetap
dapat ditafsirkan berdasarkan konfigurasi yang berlaku saat transaksi
dibuat.

## 5.2 User Management

Fungsi: - Membuat undangan pengguna. - Mengaktifkan dan menonaktifkan
akun. - Menghubungkan pengguna dengan employee profile. - Menetapkan
membership tenant. - Menetapkan role dan data scope. - Mengelola sesi
dan keamanan akun.

Aturan: - Jangan membuat akun Superadmin tanpa otorisasi. - Perubahan
role harus tercatat. - Pengguna nonaktif tidak dapat mengakses API. -
Jangan menghapus histori transaksi ketika akun dinonaktifkan.

## 5.3 Configuration Management

Konfigurasi yang dapat diatur: - Status dan kategori. - Employment
types. - Job levels. - Shift templates. - Leave types. - Payroll
components. - Approval workflows. - KPI definitions. - Cost centers. -
Financial categories. - Notification preferences. - Industry templates.

Hindari enum atau konstanta hardcode untuk nilai bisnis yang perlu
dikonfigurasi tenant. Enum teknis tetap dapat digunakan untuk status
internal yang benar-benar stabil.

------------------------------------------------------------------------

# 6. Modul HR Management

## 6.1 Employee Management

Data utama karyawan dapat mencakup: - Employee number. - Nama dan
identitas yang diperlukan. - Kontak. - Alamat sesuai kebutuhan dan
kebijakan. - Status pekerjaan. - Tanggal bergabung. - Jenis hubungan
kerja. - Posisi dan level. - Departemen dan cabang. - Atasan langsung. -
Informasi kontrak. - Dokumen kepegawaian. - Informasi darurat jika
diperlukan dan diizinkan.

Pisahkan data personal, data pekerjaan, dokumen, kompensasi, dan histori
perubahan agar hak akses dapat dibatasi.

### Aturan Bisnis

-   Employee number harus unik sesuai aturan tenant.
-   Perubahan posisi, grade, cabang, dan status memiliki effective date.
-   Perubahan tidak boleh menghapus histori.
-   Status karyawan harus mengikuti lifecycle yang dikonfigurasi.
-   Penghapusan permanen data karyawan harus dibatasi oleh retensi dan
    kewajiban hukum.

### Lifecycle Karyawan

``` text
Candidate
   |
   v
Hired / Onboarding
   |
   v
Active
   |
   +--> Probation
   +--> Leave / Suspended (sesuai kebijakan)
   +--> Transferred
   +--> Promoted / Demoted
   |
   v
Resigned / Terminated / Retired
   |
   v
Archived (sesuai kebijakan retensi)
```

Status dan transisi harus dikonfigurasi agar sesuai hukum dan kebijakan
masing-masing negara/tenant.

## 6.2 Recruitment & Onboarding

Fungsi: - Membuat requisition posisi. - Mengatur kebutuhan tenaga
kerja. - Mengelola kandidat. - Menyimpan tahapan seleksi. - Menjadwalkan
interview. - Mencatat hasil seleksi. - Membuat penawaran kerja. -
Mengubah kandidat yang diterima menjadi employee record. - Menjalankan
checklist onboarding.

Aturan: - Requisition harus memiliki posisi, unit, jumlah kebutuhan,
alasan, dan approver. - Kandidat tidak otomatis menjadi karyawan sebelum
proses penerimaan disetujui. - Dokumen kandidat memiliki permission dan
masa retensi. - Data kandidat yang tidak diterima harus mengikuti
kebijakan retensi.

## 6.3 Organization & Position Management

Fungsi: - Mengelola struktur organisasi. - Mengelola cabang, unit,
departemen, jabatan, dan level. - Menentukan reporting line. -
Menentukan kebutuhan posisi dan jumlah headcount. - Menyimpan histori
perubahan struktur.

Aturan: - Nama jabatan tidak boleh hardcode. - Posisi dapat memiliki job
level, job family, dan cost center. - Perubahan struktur memiliki
tanggal efektif. - Cegah relasi atasan yang membentuk siklus. -
Penghapusan posisi yang sudah dipakai histori harus menggunakan status
arsip/nonaktif.

## 6.4 Attendance Management

Fungsi: - Check-in dan check-out. - Koreksi absensi. - Import dari mesin
biometrik atau sistem eksternal. - Rekap kehadiran. - Keterlambatan dan
pulang awal. - Validasi anomali. - Approval koreksi absensi.

Sumber data: - Web/mobile. - QR. - Perangkat absensi. - API. -
CSV/Excel.

Aturan: - Simpan waktu kejadian dan zona waktu. - Simpan sumber event
dan external reference. - Tangani event duplikat melalui idempotency key
atau external event ID. - Pisahkan raw attendance event dari hasil rekap
attendance. - Koreksi absensi harus menyimpan nilai sebelum/sesudah,
alasan, dan pelaku. - GPS atau biometrik hanya digunakan jika ada dasar,
persetujuan, dan kontrol privasi yang sesuai.

## 6.5 Leave Management

Fungsi: - Jenis cuti. - Saldo cuti. - Pengajuan. - Approval. -
Pembatalan. - Kalender cuti. - Sinkronisasi jadwal.

Aturan: - Saldo dihitung berdasarkan kebijakan dan periode. - Cegah
pengajuan melebihi saldo kecuali jenis cuti mengizinkan. - Periksa
benturan jadwal dan kebutuhan minimum staffing jika relevan. - Approval
mengikuti workflow tenant. - Perubahan saldo harus tercatat sebagai
ledger, bukan sekadar mengganti angka saldo.

## 6.6 Shift & Workforce Scheduling

Fungsi: - Shift template. - Ketersediaan pekerja. - Kebutuhan
staffing. - Jadwal individu dan tim. - Rotasi. - Penggantian shift. -
Publikasi jadwal. - Analisis kekurangan/kelebihan tenaga kerja.

Input auto-scheduling: - Forecast kebutuhan per lokasi dan interval
waktu. - Availability. - Skill dan sertifikasi. - Kontrak dan jam
kerja. - Rest period. - Cuti. - Batas lembur. - Preferensi pekerja jika
diperbolehkan. - Biaya tenaga kerja. - Minimum staffing dan aturan
keselamatan.

Output: - Draft schedule. - Coverage gap. - Overtime estimate. - Labor
cost estimate. - Conflict list. - Explanation untuk rekomendasi.

Aturan: - Auto-scheduler menghasilkan rekomendasi/draft, bukan otomatis
menerbitkan jadwal tanpa kebijakan. - Jadwal yang dipublikasikan
memiliki versi. - Perubahan jadwal setelah publikasi harus memberi
notifikasi dan mencatat perubahan. - Patuhi aturan ketenagakerjaan
setempat yang telah dikonfigurasi dan diverifikasi.

## 6.7 Overtime Management

Fungsi: - Pengajuan lembur. - Persetujuan. - Validasi terhadap jadwal
dan kehadiran. - Perhitungan jam lembur. - Pengiriman komponen lembur ke
payroll.

Aturan: - Jam lembur tidak boleh dihitung ganda. - Perhitungan mengikuti
aturan tenant dan regulasi yang berlaku. - Simpan input, rumus/versi
kebijakan, hasil, dan approval.

## 6.8 Compensation & Benefits

Fungsi: - Salary grade. - Base salary. - Allowances. - Benefits. -
Incentives. - Effective date. - Riwayat perubahan kompensasi.

Aturan: - Akses kompensasi sangat terbatas. - Perubahan gaji memerlukan
otorisasi. - Simpan versi struktur kompensasi. - HR dapat mengelola data
sesuai kewenangan, sedangkan Finance menerima komponen yang dibutuhkan
untuk payroll. - Jangan menampilkan gaji kepada seluruh pengguna HR
secara otomatis.

## 6.9 Performance Management

Fungsi: - KPI dan target. - Performance cycle. - Self-assessment. -
Manager assessment. - Review. - Feedback. - Performance history. -
Development plan.

Aturan: - KPI harus sesuai jabatan, unit, dan industri. - Target dan
bobot dapat dikonfigurasi. - Simpan versi KPI yang digunakan pada
periode penilaian. - Nilai tidak boleh dihitung hanya dari absensi. -
Perbandingan harus memperhatikan workload, volume, kualitas, tingkat
kesulitan, dan konteks operasional. - Keputusan promosi, sanksi, atau
pemutusan hubungan kerja tidak boleh didasarkan semata-mata pada
prediksi model.

## 6.10 Training & Certification

Fungsi: - Training catalog. - Enrollment. - Attendance. - Assessment. -
Certification. - Expiry reminders. - Skill matrix.

Aturan: - Sertifikasi memiliki tanggal berlaku dan kedaluwarsa. - Posisi
tertentu dapat mensyaratkan skill/sertifikasi. - Data pelatihan dapat
digunakan sebagai faktor analisis workforce dengan kontrol privasi.

------------------------------------------------------------------------

# 7. Modul Finance Management

Finance dalam Workforce 360 dapat dikembangkan dari payroll dan
employee-related finance hingga financial management yang lebih lengkap.
Fitur akuntansi harus menjadi submodul yang jelas dan tidak disamakan
dengan payroll.

## 7.1 Finance Configuration

Konfigurasi: - Currency. - Fiscal year. - Chart of accounts. - Cost
centers. - Tax rules. - Payment methods. - Expense categories. -
Approval policies. - Payroll policies. - Accounting periods.

Aturan: - Konfigurasi memiliki effective date dan versi. - Aturan pajak
dan ketenagakerjaan harus mengikuti wilayah hukum yang relevan dan
diperiksa oleh pihak kompeten. - Jangan mengasumsikan satu aturan pajak
berlaku untuk seluruh tenant.

## 7.2 Payroll

### Input

-   Employee compensation.
-   Attendance summary.
-   Overtime.
-   Leave impact sesuai kebijakan.
-   Allowances.
-   Bonuses.
-   Incentives.
-   Deductions.
-   Tax and statutory contributions.
-   Payroll period.

### Proses

``` text
Open Payroll Period
       |
       v
Collect HR & Attendance Data
       |
       v
Validate Employee Eligibility
       |
       v
Calculate Earnings
       |
       v
Calculate Deductions & Tax
       |
       v
Generate Payroll Preview
       |
       v
Finance Validation
       |
       v
Approval Workflow
       |
       v
Payment Processing
       |
       v
Payslip & Accounting Entries
       |
       v
Close Payroll Period
```

### Aturan

-   Perhitungan menggunakan versi komponen dan aturan yang berlaku pada
    periode payroll.
-   Simpan detail perhitungan per karyawan.
-   Gunakan decimal/precision yang tepat untuk nilai uang.
-   Hindari floating point untuk nominal finansial.
-   Payroll period tidak boleh ditutup sebelum validasi dan approval
    terpenuhi.
-   Payroll yang sudah dibayar tidak diedit langsung; gunakan adjustment
    atau reversal yang tercatat.
-   Simpan hasil kalkulasi agar dapat direproduksi dan diaudit.
-   Pisahkan permission `calculate`, `approve`, dan `pay`.
-   Cegah pembayaran ganda menggunakan payment reference/idempotency.
-   Payslip hanya dapat diakses oleh karyawan terkait dan pihak yang
    berwenang.

### Payroll Components

Contoh komponen yang dapat dikonfigurasi: - Basic salary. - Position
allowance. - Transport allowance. - Meal allowance. - Overtime. -
Attendance incentive. - Performance bonus. - Reimbursement
taxable/non-taxable sesuai aturan. - Deductions. - Tax. - Statutory
contributions. - THR atau benefit tahunan sesuai wilayah dan kebijakan.

Jangan menganggap semua komponen berlaku untuk semua tenant.

## 7.3 Budget Management

Fungsi: - Annual/periodic budget. - Budget per department, branch,
project, atau cost center. - Budget allocation. - Budget revision. -
Commitment. - Actual spending. - Budget variance.

Aturan: - Budget memiliki periode dan versi. - Revisi budget harus
melalui approval. - Transaksi yang menggunakan budget harus memeriksa
ketersediaan sesuai policy. - Bedakan committed amount dengan actual
paid amount.

## 7.4 Expense Management

Fungsi: - Pengajuan biaya. - Kategori pengeluaran. - Bukti transaksi. -
Cost center. - Review. - Approval. - Payment. - Reconciliation.

Aturan: - Pengajuan harus memiliki pemohon, tanggal, kategori, nominal,
mata uang, dan bukti sesuai policy. - Cegah duplikasi menggunakan
kombinasi reference, tanggal, nominal, vendor, dan pemeriksaan
tambahan. - Deteksi duplikat hanya menjadi flag untuk review, bukan
otomatis tuduhan fraud. - Perubahan setelah approval harus memicu revisi
atau approval ulang.

## 7.5 Reimbursement

Fungsi: - Employee claim. - Upload receipt. - Category validation. -
Manager/Finance review. - Approval. - Payment status.

Aturan: - Validasi limit per kategori dan periode. - Cegah klaim
ganda. - Pisahkan status approved dengan paid. - Akses bukti transaksi
dibatasi.

## 7.6 Accounts Payable dan Accounts Receivable

Jika cakupan akuntansi penuh diaktifkan:

Accounts Payable: - Vendor. - Supplier invoice. - Due date. - Payment. -
Outstanding balance.

Accounts Receivable: - Customer. - Invoice. - Due date. - Receipt. -
Outstanding balance.

Aturan: - Invoice dan payment memiliki nomor referensi unik dalam tenant
sesuai kebijakan. - Status invoice dan pembayaran dipisahkan. -
Reconciliation harus dapat ditelusuri. - Dokumen pendukung harus
terhubung dengan transaksi.

## 7.7 Cash Flow dan Financial Reporting

Fungsi: - Cash inflow/outflow. - Cash position. - Profit and loss. -
Balance sheet. - Cash flow statement. - Budget vs actual. - Labor
cost. - Cost center report.

Laporan keuangan resmi memerlukan model akuntansi, chart of accounts,
journal entries, dan proses closing yang konsisten. Jangan membuat
laporan laba rugi hanya dari penjumlahan expense dan payroll jika
transaksi pendapatan dan akuntansi belum lengkap.

## 7.8 General Ledger dan Journal Entries

Jika full accounting menjadi bagian produk: - Chart of accounts. -
Journal entry. - Journal lines. - Posting rules. - Period close. -
Reversal. - Trial balance. - Financial statements.

Aturan: - Total debit harus sama dengan total kredit pada setiap
journal. - Journal yang sudah posted tidak diedit langsung. - Koreksi
dilakukan dengan reversal/adjustment. - Periode yang sudah ditutup hanya
dapat dibuka kembali melalui otorisasi khusus dan audit.

------------------------------------------------------------------------

# 8. Modul Operations Management

Operations bersifat configurable per industri. Jangan mengharuskan
seluruh tenant menggunakan inventory, procurement, maintenance, atau
task management.

## 8.1 Task & Work Order

Fungsi: - Task creation. - Assignment. - Priority. - Due date. -
Status. - Checklist. - Evidence. - Review. - Completion.

Aturan: - Task dapat terhubung dengan employee, branch, department,
asset, atau project. - Perubahan status mengikuti workflow. - Task
completion dapat menjadi sumber KPI hanya jika metrik dan konteksnya
valid.

## 8.2 Inventory Management

Fungsi: - Item catalog. - Warehouse/location. - Stock movement. - Stock
opname. - Minimum stock. - Transfer. - Adjustment. - Expiry tracking.

Aturan: - Simpan stock movement sebagai ledger. - Jangan hanya menimpa
angka stok tanpa histori. - Setiap adjustment harus memiliki alasan dan
pelaku. - Cegah negative stock jika policy tidak mengizinkan. -
Batch/serial/expiry tracking diaktifkan sesuai industri.

## 8.3 Procurement

Fungsi: - Purchase request. - Approval. - Purchase order. - Vendor. -
Goods receipt. - Invoice matching. - Payment handoff ke Finance.

Aturan: - Purchase request, purchase order, goods receipt, dan invoice
merupakan tahap berbeda. - Terapkan approval limit. - Gunakan matching
antara PO, penerimaan barang, dan invoice jika proses tenant
membutuhkannya.

## 8.4 Asset Management

Fungsi: - Asset register. - Assignment. - Location. - Maintenance
schedule. - Warranty. - Condition. - Disposal.

Aturan: - Asset memiliki histori kepemilikan/lokasi. - Perawatan dan
penghapusan dicatat. - Asset dapat dikaitkan dengan employee atau unit.

## 8.5 Maintenance

Fungsi: - Preventive maintenance. - Corrective maintenance. - Work
order. - Downtime. - Parts usage. - Maintenance cost.

Relevan untuk manufaktur, rumah sakit, hotel, dan organisasi yang
mengelola fasilitas.

## 8.6 Industry Extensions

Gunakan modul/extension opsional, misalnya: - F&B: POS integration,
menu, ingredient usage. - Hospital: HIS/queue integration, clinical
staffing context. - Hotel: PMS integration, occupancy, housekeeping. -
Retail: POS, stock, returns, promotion. - Manufacturing: MES,
production, downtime, quality. - Government: program/activity, service
completion, unit output. - Education: academic system, class schedule,
student service.

Jangan membangun seluruh domain industri sebagai field wajib pada tabel
inti. Gunakan extension schema atau bounded module yang sesuai.

------------------------------------------------------------------------

# 9. Modul Documents & Workflow

## 9.1 Document Management

Fungsi: - Upload/download. - Metadata. - Category. - Version. -
Expiration date. - Access control. - Search. - Archive. - Retention
policy.

Aturan: - File privat tidak boleh disajikan melalui public URL tanpa
kontrol. - Download harus melewati authorization dan tenant scope. -
Validasi ukuran, tipe MIME, ekstensi, dan isi file bila relevan. -
Simpan file pada object storage; metadata disimpan di database. - Catat
upload, download, perubahan, dan penghapusan sesuai kebutuhan audit. -
Versi dokumen lama tidak ditimpa tanpa histori.

## 9.2 Workflow Engine

Workflow dapat digunakan oleh: - Leave approval. - Overtime approval. -
Recruitment approval. - Expense approval. - Reimbursement approval. -
Payroll approval. - Purchase request. - Document review.

Workflow terdiri dari: - Workflow definition. - Workflow version. -
Steps. - Conditions. - Approver assignment. - Escalation rules. - SLA. -
Status transition.

Aturan: - Workflow yang sudah digunakan transaksi harus tetap memiliki
versi historis. - Perubahan definisi workflow berlaku untuk transaksi
baru, kecuali ada mekanisme migrasi yang disetujui. - Approval harus
mencatat actor, waktu, keputusan, komentar, dan versi workflow. - Cegah
pengguna menyetujui transaksi sendiri jika kebijakan melarang. -
Delegation harus memiliki masa berlaku dan audit.

## 9.3 Notification

Channel: - In-app. - Email. - Push notification. - Integrasi messaging
jika diaktifkan.

Event: - Approval requested. - Approval completed/rejected. - Shift
published/changed. - Leave status changed. - Contract expiring. -
Certification expiring. - Payroll published. - Budget threshold
reached. - Anomaly flagged.

Gunakan queue untuk pengiriman. Simpan status delivery dan retry policy.
Jangan mengirim data sensitif lengkap dalam notifikasi.

------------------------------------------------------------------------

# 10. Business Intelligence

## 10.1 Tujuan

BI mengubah data operasional menjadi informasi yang dapat dipahami untuk
memantau kondisi perusahaan, unit, cabang, tenaga kerja, dan keuangan.

## 10.2 Dashboard

Dashboard awal: 1. Executive Dashboard. 2. HR / Workforce Dashboard. 3.
Finance Dashboard. 4. Operations Dashboard. 5. Branch / Unit
Intelligence. 6. Performance Dashboard. 7. Data Quality Dashboard. 8.
Data Science Dashboard.

## 10.3 KPI Framework

KPI harus dikonfigurasi berdasarkan: - Tenant. - Industri. - Modul. -
Unit atau cabang. - Periode. - Target. - Formula. - Satuan. - Arah
indikator (lebih tinggi lebih baik atau lebih rendah lebih baik). -
Bobot jika relevan. - Data source. - Versi definisi.

Contoh KPI: - F&B: sales per labor hour, labor cost ratio, order
fulfillment time. - Hospital: service waiting time, workload per unit,
appointment utilization. - Government: service completion, program
milestone completion. - Retail: sales per staff hour, conversion, stock
availability. - Hotel: occupancy context, housekeeping turnaround. -
Manufacturing: output per labor hour, downtime, defect rate.

KPI industri yang berbeda tidak boleh dipaksa menjadi satu skor
universal tanpa normalisasi dan justifikasi.

## 10.4 Metric Calculation

Setiap metrik harus memiliki: - Definisi. - Formula. - Unit. - Filter. -
Periode. - Data source. - Refresh schedule. - Owner. - Data quality
status.

Tampilkan waktu pembaruan dan periode data pada dashboard.

## 10.5 Historical Snapshot

Simpan snapshot atau agregasi historis agar perubahan definisi KPI tidak
mengubah laporan masa lalu secara diam-diam.

Jika definisi KPI berubah: - Buat versi baru. - Tandai tanggal
efektif. - Tentukan apakah histori akan dihitung ulang. - Simpan hasil
lama dan hasil baru bila diperlukan untuk audit.

------------------------------------------------------------------------

# 11. Data Platform & ETL/ELT

## 11.1 Sumber Data

Empat kelompok sumber:

1.  **Internal application data:** employee, attendance, payroll, leave,
    schedule, expense, task, inventory, KPI.
2.  **External systems:** HRIS, biometric attendance, POS, ERP, HIS/EMR,
    PMS, MES, accounting, banking.
3.  **External reference data:** public holidays, regulations, regional
    data, exchange rates, weather jika relevan.
4.  **User-provided data:** Excel, CSV, dokumen, dan historical records.

## 11.2 Import Pipeline

``` text
Upload / API / Connector
          |
          v
Raw Staging
          |
          v
File & Schema Validation
          |
          v
Column Mapping
          |
          v
Data Type & Business Validation
          |
          v
Duplicate Detection
          |
          v
Preview & Error Report
          |
          v
User Confirmation
          |
          v
Commit to Operational / Staging Tables
          |
          v
Audit & Import Summary
```

Aturan: - Simpan file sumber dan metadata import sesuai retensi. -
Tampilkan baris gagal dan alasan validasi. - Jangan mengimpor sebagian
data tanpa melaporkan hasil parsial. - Gunakan idempotency dan external
identifiers untuk mencegah duplikasi. - Bedakan duplikasi berdasarkan
key bisnis, bukan hanya kesamaan tampilan. - User harus dapat meninjau
mapping sebelum commit.

## 11.3 Data Layers

### Raw Layer

Menyimpan payload atau data sumber sedekat mungkin dengan bentuk asal.

### Cleaned Layer

Data yang sudah dinormalisasi, divalidasi, dan dipetakan.

### Data Warehouse

Data historis terintegrasi untuk analitik lintas modul.

### Feature Dataset / Feature Store

Variabel yang dipakai untuk training dan inference model.

### Prediction Store

Hasil prediksi, confidence, model version, timestamp, dan referensi
data.

### Analytics Mart

Agregasi siap pakai untuk dashboard.

## 11.4 Data Lineage

Untuk setiap dataset dan metrik, simpan: - Source system. - Source
record/reference. - Import batch atau job ID. - Timestamp. -
Transformation version. - Validation status. - Data owner. - Tenant. -
Data period.

------------------------------------------------------------------------

# 12. Data Science & Intelligence Engine

## 12.1 Prinsip

Data Science dibangun bertahap. Prediksi tidak boleh dibuat hanya agar
dashboard terlihat canggih.

Sebelum model digunakan, pastikan: - Data historis cukup. - Label atau
target tersedia dan dapat dipercaya. - Missing data dianalisis. - Data
leakage dicegah. - Model dievaluasi pada data yang tidak digunakan untuk
training. - Hasil memiliki baseline pembanding. - Model dipantau setelah
digunakan. - Keterbatasan dan ketidakpastian dijelaskan.

Jika data belum memadai, tampilkan descriptive analytics dan nyatakan
bahwa prediksi belum tersedia.

## 12.2 Use Case

### A. Workforce Demand Forecasting

Tujuan: Memprediksi kebutuhan tenaga kerja berdasarkan waktu, lokasi,
beban kerja, dan pola operasional.

Input: - Historical staffing. - Sales/orders/patient volume/production
volume sesuai industri. - Shift history. - Calendar and holidays. -
Seasonality. - Events. - Service demand.

Output: - Forecast demand per interval. - Estimated staff requirement. -
Confidence interval. - Forecast horizon. - Model version.

Model: - Baseline moving average. - Exponential smoothing. - Time-series
models. - Gradient boosting dengan fitur waktu dan demand jika sesuai.

### B. Absenteeism Pattern Analysis

Tujuan: Memahami tren ketidakhadiran dan kebutuhan staffing, bukan
memberi label negatif kepada karyawan.

Input: - Attendance history. - Leave categories. - Schedule. - Unit and
period context.

Output: - Aggregate absence trend. - Coverage risk. - Pattern alerts.

Prediksi risiko individual, jika benar-benar dibutuhkan, harus melalui
legal/privacy review dan tidak boleh menjadi dasar sanksi otomatis.

### C. Attrition Risk Analysis

Tujuan: Mengidentifikasi pola turnover dan faktor organisasi yang
berkaitan dengan risiko kehilangan tenaga kerja.

Input yang dapat dipertimbangkan secara sah: - Tenure. - Job
family/level. - Workload indicators. - Career progression. - Training
opportunities. - Organizational changes. - Historical voluntary turnover
labels.

Output: - Risk band. - Explanation. - Confidence. - Model version. -
Recommended supportive interventions.

Larangan: - Jangan gunakan model sebagai dasar otomatis pemecatan,
promosi, penurunan jabatan, atau sanksi. - Hindari atribut sensitif dan
proxy diskriminatif. - Sediakan proses koreksi data dan human review.

### D. Payroll Cost Forecasting

Tujuan: Memprediksi biaya tenaga kerja berdasarkan headcount, struktur
kompensasi, jadwal, lembur, dan perubahan organisasi.

Output: - Projected payroll cost. - Cost by department/branch. -
Scenario comparison. - Assumptions and confidence range.

### E. Anomaly Detection

Contoh: - Lonjakan lembur. - Perubahan biaya payroll tidak biasa. -
Duplikasi reimbursement. - Ketidakwajaran stock movement. - Perubahan
performa operasional yang tidak biasa.

Model: - Statistical thresholds. - Isolation Forest. - Local Outlier
Factor. - Time-series anomaly detection.

Output anomaly harus menjadi flag untuk investigasi, bukan bukti fraud
atau pelanggaran.

### F. Employee / Branch Segmentation

Tujuan: Mengelompokkan pola yang relevan untuk perencanaan dan
pengembangan organisasi.

Metode: - K-Means. - Hierarchical clustering. - DBSCAN. - PCA untuk
eksplorasi atau reduksi dimensi.

Clustering tidak boleh dianggap sebagai label kualitas atau nilai
seseorang.

### G. Prescriptive Analytics & Workforce Optimization

Tujuan: Memberi rekomendasi alokasi staf dan jadwal dengan
mempertimbangkan: - Kebutuhan operasional. - Availability. - Skill. -
Rest period. - Labor constraints. - Budget. - Service coverage. -
Fairness constraints.

Metode: - Linear programming. - Integer programming. - Constraint
optimization. - Heuristics untuk skala besar.

Hasil harus menjelaskan trade-off, batasan, dan alasan rekomendasi.

### H. What-if Simulation

Skenario: - Menambah atau mengurangi tenaga kerja. - Mengubah jam
operasional. - Menambah cabang. - Mengubah komponen gaji. - Mengubah
target atau volume layanan.

Output: - Estimated cost impact. - Staffing impact. - Operational
impact. - Assumptions. - Sensitivity range.

### I. Root Cause / Diagnostic Analytics

Analisis hubungan antara: - Staffing. - Workload. - Service volume. -
Overtime. - Absence. - Quality. - Branch performance.

Korelasi tidak boleh disebut sebagai sebab-akibat tanpa desain analisis
kausal yang sesuai.

### J. Natural Language Analytics / AI Data Analyst

Pengguna dapat bertanya, misalnya: - Berapa jumlah karyawan aktif pada
periode tertentu? - Bagaimana tren biaya payroll tiga bulan terakhir? -
Cabang mana yang mengalami kekurangan staffing? - Faktor apa yang
berhubungan dengan kenaikan lembur?

Alur: 1. Autentikasi dan resolve tenant. 2. Identifikasi intent dan
metrik. 3. Periksa permission serta data scope. 4. Pilih semantic metric
atau query yang diizinkan. 5. Jalankan query terkontrol dan read-only.
6. Validasi hasil dan periode. 7. Susun jawaban, tabel, atau chart. 8.
Sertakan sumber data, filter, waktu refresh, dan keterbatasan.

Keamanan: - Jangan memberi model akses database bebas. - Jangan
mengeksekusi SQL mentah dari teks pengguna. - Gunakan semantic layer,
query templates, allowlisted dimensions/measures, atau query planner
tervalidasi. - Terapkan row-level security di backend, bukan hanya pada
prompt. - Jangan mengirim data sensitif ke penyedia AI eksternal tanpa
dasar, izin, dan kontrol yang sesuai. - Catat query metadata dan akses,
tanpa menyimpan informasi sensitif yang tidak diperlukan.

## 12.3 Model Lifecycle

``` text
Data Selection
      |
      v
Data Quality Check
      |
      v
Feature Engineering
      |
      v
Train / Validation / Test
      |
      v
Model Evaluation
      |
      v
Approval & Model Registry
      |
      v
Deployment
      |
      v
Inference
      |
      v
Monitoring & Drift Detection
      |
      +----> Retraining / Rollback
```

Setiap model menyimpan: - Model ID dan version. - Use case. - Training
dataset reference. - Feature definition version. - Training period. -
Evaluation metrics. - Limitations. - Approval status. - Deployment
status. - Created by. - Timestamp.

## 12.4 Evaluasi Model

Gunakan metrik yang sesuai dengan masalah:

  -----------------------------------------------------------------------
  Problem                             Contoh Evaluasi
  ----------------------------------- -----------------------------------
  Regression / cost forecast          MAE, RMSE, MAPE bila sesuai

  Classification                      Precision, Recall, F1, ROC-AUC,
                                      PR-AUC

  Time series                         Backtesting, MAE, RMSE, forecast
                                      interval coverage

  Clustering                          Silhouette dan evaluasi
                                      interpretabilitas

  Anomaly detection                   Precision/recall dari hasil review,
                                      false positive rate

  Optimization                        Constraint satisfaction, cost,
                                      coverage, fairness
  -----------------------------------------------------------------------

Jangan menggunakan satu metrik untuk semua model.

------------------------------------------------------------------------

# 13. API Design

## 13.1 Standar API

-   Gunakan prefix versi, misalnya `/api/v1`.
-   Gunakan resource naming yang konsisten.
-   Gunakan HTTP method sesuai semantik.
-   Gunakan pagination untuk list.
-   Gunakan filter dan sorting yang di-allowlist.
-   Gunakan validation server-side.
-   Gunakan idempotency untuk operasi yang dapat terkirim ulang.
-   Gunakan format error yang konsisten.
-   Jangan mengembalikan kolom sensitif jika tidak diperlukan.

## 13.2 Contoh Endpoint

### Authentication & Core

  --------------------------------------------------------------------------
  Method                  Endpoint                   Fungsi
  ----------------------- -------------------------- -----------------------
  POST                    `/api/v1/auth/login`       Login

  POST                    `/api/v1/auth/logout`      Logout

  GET                     `/api/v1/me`               Profil pengguna aktif

  GET                     `/api/v1/tenants`          Tenant yang dapat
                                                     diakses

  POST                    `/api/v1/tenants/active`   Mengganti konteks
                                                     tenant melalui validasi
                                                     membership
  --------------------------------------------------------------------------

### HR

  Method   Endpoint                           Fungsi
  -------- ---------------------------------- ------------------------
  GET      `/api/v1/employees`                Daftar karyawan
  POST     `/api/v1/employees`                Membuat karyawan
  GET      `/api/v1/employees/{id}`           Detail karyawan
  PATCH    `/api/v1/employees/{id}`           Mengubah data karyawan
  GET      `/api/v1/organization/units`       Struktur organisasi
  GET      `/api/v1/attendance`               Rekap absensi
  POST     `/api/v1/attendance/corrections`   Pengajuan koreksi
  GET      `/api/v1/leaves`                   Daftar cuti
  POST     `/api/v1/leaves`                   Pengajuan cuti
  GET      `/api/v1/schedules`                Jadwal kerja
  POST     `/api/v1/schedules/generate`       Membuat draft jadwal

### Finance

  Method   Endpoint                                Fungsi
  -------- --------------------------------------- -----------------------
  GET      `/api/v1/payroll/periods`               Periode payroll
  POST     `/api/v1/payroll/runs`                  Membuat payroll run
  POST     `/api/v1/payroll/runs/{id}/calculate`   Menghitung payroll
  POST     `/api/v1/payroll/runs/{id}/submit`      Mengajukan approval
  POST     `/api/v1/payroll/runs/{id}/approve`     Menyetujui payroll
  POST     `/api/v1/payroll/runs/{id}/payments`    Memproses pembayaran
  GET      `/api/v1/budgets`                       Daftar anggaran
  GET      `/api/v1/expenses`                      Daftar pengeluaran
  POST     `/api/v1/expenses`                      Pengajuan pengeluaran
  GET      `/api/v1/financial-reports`             Laporan keuangan

### Operations

  Method   Endpoint                         Fungsi
  -------- -------------------------------- ----------------------
  GET      `/api/v1/tasks`                  Daftar tugas
  POST     `/api/v1/tasks`                  Membuat tugas
  GET      `/api/v1/inventory/items`        Daftar item
  POST     `/api/v1/inventory/movements`    Pergerakan stok
  GET      `/api/v1/assets`                 Daftar aset
  POST     `/api/v1/procurement/requests`   Permintaan pembelian

### BI & Data Science

  Method   Endpoint                             Fungsi
  -------- ------------------------------------ -----------------------------------------
  GET      `/api/v1/analytics/executive`        Executive dashboard
  GET      `/api/v1/analytics/workforce`        Workforce dashboard
  GET      `/api/v1/analytics/finance`          Finance dashboard
  GET      `/api/v1/analytics/branches`         Branch comparison
  GET      `/api/v1/intelligence/forecasts`     Hasil forecast
  POST     `/api/v1/intelligence/simulations`   Menjalankan simulasi
  POST     `/api/v1/ai/ask`                     Pertanyaan data dengan akses terkontrol

### Administration

  Method   Endpoint                      Fungsi
  -------- ----------------------------- -------------------
  GET      `/api/v1/admin/users`         Pengguna
  GET      `/api/v1/admin/roles`         Role
  PATCH    `/api/v1/admin/roles/{id}`    Perubahan role
  GET      `/api/v1/admin/permissions`   Daftar permission
  GET      `/api/v1/admin/audit-logs`    Audit log

Daftar ini merupakan rancangan awal. Setiap endpoint harus dilindungi
permission, tenant scope, validation, dan policy yang relevan.

## 13.3 Response Format

Contoh sukses:

``` json
{
  "data": {
    "id": "resource-id",
    "status": "active"
  },
  "meta": {
    "request_id": "request-id"
  }
}
```

Contoh list:

``` json
{
  "data": [],
  "meta": {
    "page": 1,
    "per_page": 20,
    "total": 0
  }
}
```

Contoh error:

``` json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Anda tidak memiliki izin untuk melakukan tindakan ini.",
    "request_id": "request-id"
  }
}
```

Jangan menampilkan stack trace, SQL, secret, atau detail internal pada
response production.

------------------------------------------------------------------------

# 14. Rancangan Database Konseptual

Database perlu dibagi berdasarkan domain. Nama tabel berikut adalah
usulan dan dapat disesuaikan.

## 14.1 Core & Tenant

-   `tenants`
-   `legal_entities`
-   `branches`
-   `organization_units`
-   `departments`
-   `positions`
-   `job_levels`
-   `employment_types`
-   `users`
-   `user_tenant_memberships`
-   `roles`
-   `permissions`
-   `user_roles`
-   `role_permissions`
-   `user_data_scopes`
-   `audit_logs`
-   `system_settings`

## 14.2 HR

-   `employees`
-   `employee_contacts`
-   `employee_emergency_contacts`
-   `employee_assignments`
-   `employee_contracts`
-   `employee_documents`
-   `employee_status_histories`
-   `requisitions`
-   `candidates`
-   `candidate_applications`
-   `interviews`
-   `onboarding_tasks`
-   `attendance_events`
-   `attendance_summaries`
-   `attendance_corrections`
-   `leave_types`
-   `leave_balances`
-   `leave_transactions`
-   `leave_requests`
-   `shift_templates`
-   `shifts`
-   `shift_assignments`
-   `overtime_requests`
-   `compensation_structures`
-   `employee_compensations`
-   `performance_cycles`
-   `kpi_definitions`
-   `performance_targets`
-   `performance_reviews`
-   `training_courses`
-   `training_enrollments`
-   `employee_certifications`

## 14.3 Finance

-   `fiscal_years`
-   `accounting_periods`
-   `currencies`
-   `exchange_rates`
-   `chart_of_accounts`
-   `cost_centers`
-   `payroll_periods`
-   `payroll_runs`
-   `payroll_items`
-   `payroll_components`
-   `payroll_calculation_details`
-   `payslips`
-   `payment_batches`
-   `payment_transactions`
-   `budgets`
-   `budget_lines`
-   `budget_revisions`
-   `expenses`
-   `expense_items`
-   `reimbursements`
-   `vendors`
-   `customers`
-   `invoices`
-   `invoice_lines`
-   `journal_entries`
-   `journal_entry_lines`
-   `bank_reconciliations`

## 14.4 Operations

-   `tasks`
-   `task_assignments`
-   `work_orders`
-   `inventory_items`
-   `warehouses`
-   `stock_movements`
-   `stock_balances`
-   `stock_adjustments`
-   `purchase_requests`
-   `purchase_orders`
-   `goods_receipts`
-   `assets`
-   `asset_assignments`
-   `maintenance_schedules`
-   `maintenance_records`

## 14.5 Workflow & Documents

-   `documents`
-   `document_versions`
-   `document_access_rules`
-   `workflow_definitions`
-   `workflow_versions`
-   `workflow_steps`
-   `workflow_instances`
-   `workflow_approvals`
-   `notifications`
-   `notification_deliveries`

## 14.6 Data Platform & Intelligence

-   `data_sources`
-   `integration_connections`
-   `integration_sync_runs`
-   `import_batches`
-   `import_rows`
-   `data_quality_checks`
-   `kpi_snapshots`
-   `analytics_jobs`
-   `model_registry`
-   `model_versions`
-   `model_evaluations`
-   `prediction_runs`
-   `prediction_results`
-   `simulation_runs`
-   `ai_query_logs`

## 14.7 Database Rules

-   Gunakan primary key yang konsisten.
-   Tambahkan `tenant_id` pada tabel tenant-owned.
-   Gunakan foreign key untuk relasi yang relevan.
-   Tambahkan unique constraint untuk key bisnis dalam konteks tenant.
-   Tambahkan index pada kolom filter dan relasi yang sering digunakan.
-   Gunakan transaksi database untuk proses multi-tabel yang harus
    atomik.
-   Gunakan decimal untuk nominal uang.
-   Simpan waktu dalam format konsisten dan konversikan sesuai timezone
    tenant saat ditampilkan.
-   Simpan histori untuk data yang berubah secara temporal.
-   Tentukan soft delete, archive, dan retention policy berdasarkan
    jenis data.
-   Jangan menyimpan seluruh domain ke satu tabel generik besar.

------------------------------------------------------------------------

# 15. Integration Management

## 15.1 Jenis Integrasi

-   REST API.
-   Webhook.
-   CSV/Excel.
-   Read-only database connection jika disetujui.
-   Attendance device.
-   POS.
-   ERP/accounting.
-   HIS/EMR.
-   PMS.
-   MES/IoT.
-   Banking/payment gateway.
-   Identity provider.

## 15.2 Connector Design

Setiap koneksi menyimpan: - Tenant owner. - Provider. - Connection
status. - Authentication method. - Secret reference. - Sync frequency. -
Last successful sync. - Last error. - Data mapping version.

Secret harus disimpan pada secret manager atau storage terenkripsi yang
sesuai. Jangan menaruh credential dalam source code atau log.

## 15.3 Webhook

-   Verifikasi signature.
-   Validasi timestamp.
-   Tolak replay request.
-   Gunakan idempotency.
-   Simpan event ID.
-   Jalankan proses berat melalui queue.
-   Catat hasil pemrosesan.

## 15.4 Sync Reliability

-   Retry dengan exponential backoff.
-   Dead-letter handling untuk event yang gagal berulang.
-   Monitoring status sinkronisasi.
-   Rekonsiliasi data setelah kegagalan.
-   Jangan menganggap HTTP 200 selalu berarti data sudah benar-benar
    masuk.

------------------------------------------------------------------------

# 16. Workflow dan Status Transaksi

Setiap domain harus memiliki state transition yang jelas.

Contoh leave:

``` text
draft -> submitted -> under_review
                     |        |
                     v        v
                  approved  rejected
                     |
                     v
                  completed
```

Contoh expense:

``` text
draft -> submitted -> reviewed -> approved -> payment_pending -> paid
                         |            |
                         v            v
                      rejected      rejected
```

Contoh procurement:

``` text
request_draft
  -> submitted
  -> approved
  -> purchase_order_created
  -> goods_received
  -> invoice_matched
  -> payment_requested
  -> closed
```

Aturan: - Transisi status harus divalidasi backend. - Status tidak boleh
diubah bebas melalui update field generik. - Simpan transition
history. - Gunakan optimistic locking/versioning bila ada risiko
perubahan bersamaan. - Approval memerlukan actor dan timestamp. -
Perubahan setelah approval dapat memerlukan approval ulang.

------------------------------------------------------------------------

# 17. Queue, Scheduler, dan Background Jobs

Gunakan queue untuk pekerjaan yang tidak perlu dilakukan dalam request
HTTP.

Contoh: - Mengirim notifikasi. - Import file besar. - Export laporan. -
Payroll calculation batch. - Sinkronisasi sistem eksternal. - Membuat
agregasi dashboard. - ETL/ELT. - Training dan inference model. -
Pembuatan dokumen massal.

Aturan: - Job harus idempotent jika memungkinkan. - Simpan status job. -
Simpan error yang aman untuk diagnosis. - Retry harus dibatasi. - Jangan
menjalankan job berat tanpa tenant context. - Pastikan job memvalidasi
ulang izin atau otorisasi saat aksi dilakukan, bukan hanya ketika job
dibuat. - Sediakan monitoring antrean dan dead-letter handling.

Scheduler: - Payroll period reminders. - Contract expiry reminders. -
Certification expiry reminders. - Scheduled data sync. - KPI snapshot
refresh. - Forecast refresh. - Model monitoring.

Jadwal harus mengikuti timezone tenant.

------------------------------------------------------------------------

# 18. Audit, Logging, dan Monitoring

## 18.1 Audit Log

Catat: - Actor. - Tenant. - Action. - Resource type dan ID. -
Timestamp. - Before/after values yang relevan. - Reason. - Request ID. -
Source IP/user agent bila sesuai kebijakan.

Prioritaskan: - Perubahan employee data sensitif. - Perubahan
compensation. - Payroll calculate/approve/pay. - Expense approval dan
payment. - Perubahan role/permission/scope. - Export/download data
sensitif. - Perubahan konfigurasi. - Akses lintas tenant.

Jangan menyimpan password, token, secret, atau informasi sensitif
berlebihan dalam audit payload.

## 18.2 Application Logging

Gunakan structured logging dengan: - Request ID. - Job ID. - Tenant ID
jika aman dan relevan. - Actor ID. - Module. - Severity. - Error code.

Jangan memasukkan isi dokumen, credential, atau data pribadi lengkap ke
log biasa.

## 18.3 Monitoring

Pantau: - API latency. - Error rate. - Queue depth. - Failed jobs. -
Database performance. - Integration sync health. - ETL freshness. -
Model performance. - Data quality. - Storage usage.

------------------------------------------------------------------------

# 19. Security dan Privacy

## 19.1 Security Baseline

-   HTTPS.
-   Secure password hashing.
-   MFA untuk akun administratif jika tersedia.
-   Session/token expiry dan revocation.
-   Rate limiting.
-   Input validation.
-   Output filtering.
-   CSRF protection untuk session-based web.
-   CORS allowlist.
-   SQL injection prevention melalui parameterized queries/ORM.
-   XSS protection.
-   File upload validation.
-   Authorization pada seluruh endpoint dan file.
-   Encryption at rest dan in transit sesuai risiko.
-   Backup dan restore testing.
-   Dependency vulnerability scanning.
-   Secrets management.

## 19.2 Data Privacy

-   Kumpulkan data minimum yang diperlukan.
-   Tentukan tujuan penggunaan data.
-   Batasi akses berdasarkan kebutuhan kerja.
-   Terapkan retention dan deletion policy.
-   Berikan proses koreksi data.
-   Lindungi data payroll, identitas, dokumen, dan evaluasi.
-   Evaluasi legal basis sebelum mengintegrasikan data sensitif.
-   Jangan memakai data lintas tenant untuk training bersama tanpa dasar
    hukum, izin, dan governance yang tepat.

## 19.3 File Upload Security

-   Validasi extension, MIME type, dan file signature.
-   Batasi ukuran dan jumlah file.
-   Rename file menggunakan identifier acak.
-   Simpan di storage privat.
-   Scan file jika infrastruktur mendukung.
-   Cegah path traversal.
-   Jangan percaya nama file dari pengguna.
-   Terapkan permission dan tenant scope pada download.

------------------------------------------------------------------------

# 20. Error Handling dan Data Consistency

## 20.1 Error Standard

Gunakan error code stabil, misalnya: - `UNAUTHENTICATED` - `FORBIDDEN` -
`TENANT_CONTEXT_REQUIRED` - `RESOURCE_NOT_FOUND` - `VALIDATION_FAILED` -
`INVALID_STATE_TRANSITION` - `DUPLICATE_RESOURCE` -
`INTEGRATION_FAILED` - `JOB_FAILED`

## 20.2 Transactional Consistency

Gunakan database transaction untuk proses seperti: - Membuat employee
dan assignment awal. - Posting journal. - Mengunci payroll run. -
Mengubah role dan permission. - Menyimpan approval dan status transaksi.

## 20.3 Idempotency

Gunakan idempotency key untuk: - Payment request. - Webhook event. -
Import batch. - Attendance event. - Payroll submission. - External
integration callbacks.

Tujuannya mencegah transaksi ganda akibat retry atau request berulang.

------------------------------------------------------------------------

# 21. Testing Strategy

## 21.1 Unit Test

Uji: - Formula payroll. - Leave balance. - Overtime calculation. - KPI
calculation. - Budget validation. - State transition. - Permission
resolution. - Data scope resolver.

## 21.2 Feature / Integration Test

Uji: - Login dan tenant selection. - Employee CRUD. - Attendance
import. - Leave approval. - Schedule generation. - Payroll run sampai
payment. - Expense workflow. - Document access. - Dashboard API. -
Integration webhook.

## 21.3 Authorization Test

Untuk setiap role uji: - Akses yang seharusnya diizinkan. - Akses yang
seharusnya ditolak. - Akses data tenant lain. - Akses cabang/departemen
lain. - Detail dengan ID yang ditebak. - Export dan download. - Endpoint
background job.

## 21.4 Data Science Test

-   Data leakage checks.
-   Train/test separation.
-   Backtesting.
-   Baseline comparison.
-   Fairness and bias assessment.
-   Drift monitoring.
-   Reproducibility.
-   Confidence/calibration bila relevan.

## 21.5 Load & Reliability Test

Uji: - Pagination pada data besar. - Concurrent attendance events. -
Payroll batch. - Import/export besar. - Queue retry. - Dashboard
query. - Tenant isolation saat beban tinggi.

------------------------------------------------------------------------

# 22. Tahapan Implementasi

Jangan membangun semua modul sekaligus. Gunakan urutan bertahap agar
data dan aturan bisnis dapat divalidasi.

## Phase 0 --- Product & Domain Definition

-   Tentukan model tenant.
-   Tentukan role dan permission.
-   Tentukan industri target awal.
-   Tentukan modul wajib dan opsional.
-   Definisikan workflow utama.
-   Definisikan data dictionary.
-   Definisikan KPI dan source data.
-   Sepakati batas finance: payroll saja atau full accounting.

## Phase 1 --- Core Platform

-   Tenant management.
-   User management.
-   Authentication.
-   RBAC.
-   Data scope.
-   Organization structure.
-   Audit logs.
-   Configuration.

## Phase 2 --- HR Foundation

-   Employee management.
-   Employee lifecycle.
-   Position and organization.
-   Attendance.
-   Leave.
-   Shift and scheduling.
-   Document management.

## Phase 3 --- Payroll & Finance Foundation

-   Compensation structures.
-   Payroll periods and calculation.
-   Approval.
-   Payment tracking.
-   Expense and reimbursement.
-   Budget foundation.
-   Financial reports sesuai data yang tersedia.

## Phase 4 --- Operations

-   Tasks and work orders.
-   Inventory.
-   Procurement.
-   Asset management.
-   Industry-specific integrations.

## Phase 5 --- BI & Data Platform

-   Import wizard.
-   Integration framework.
-   Raw/cleaned data.
-   Warehouse.
-   KPI definitions.
-   Dashboard aggregates.
-   Data lineage and quality.

## Phase 6 --- Data Science

Mulai dari use case yang datanya sudah memadai: 1. Workforce demand
forecasting. 2. Payroll cost forecasting. 3. Anomaly detection. 4.
Branch performance diagnostics. 5. Workforce optimization. 6. Attrition
analysis jika governance dan label memadai.

## Phase 7 --- AI Data Analyst & Decision Intelligence

-   Semantic layer.
-   Natural language query.
-   Permission-aware data retrieval.
-   Explanation and citations to internal data sources.
-   What-if simulation.
-   Recommendation workflow.
-   Human approval.

## Phase 8 --- Enterprise Readiness

-   Security review.
-   Privacy assessment.
-   Disaster recovery.
-   Performance testing.
-   Monitoring and alerting.
-   Integration hardening.
-   Localization.
-   Compliance review.
-   Production rollout.

------------------------------------------------------------------------

# 23. MVP yang Direkomendasikan

Agar proyek dapat dibangun dan diuji, MVP sebaiknya tidak langsung
mencakup seluruh akuntansi dan semua extension industri.

## MVP Scope

### Core

-   Multi-tenant.
-   Authentication.
-   HR, Finance, Superadmin roles.
-   Permission dan data scope.
-   Organization structure.
-   Audit log.

### HR

-   Employee.
-   Position/department/branch.
-   Attendance.
-   Leave.
-   Basic scheduling.
-   Basic performance target.

### Finance

-   Compensation configuration.
-   Payroll calculation.
-   Payroll approval workflow.
-   Payment status tracking.
-   Basic expense/reimbursement.
-   Basic labor cost report.

### BI

-   Executive dashboard.
-   Workforce dashboard.
-   Payroll cost dashboard.
-   Branch comparison.
-   Excel/CSV import.
-   Data quality status.

### Data Science

-   Descriptive trend analysis.
-   Workforce demand forecast jika data cukup.
-   Payroll cost forecast jika data cukup.
-   Basic anomaly flags.

## MVP Acceptance Criteria

-   Tenant A tidak dapat membaca data Tenant B.
-   HR dapat mengelola employee data sesuai scope.
-   Finance dapat menjalankan payroll tanpa dapat mengubah employee
    master data.
-   Payroll memiliki perhitungan yang dapat ditelusuri.
-   Approval dan payment terpisah.
-   Dashboard menampilkan sumber dan periode data.
-   Import memiliki preview dan error report.
-   Prediksi dievaluasi terhadap baseline dan data historis.
-   Akses sensitif menghasilkan audit log.

------------------------------------------------------------------------

# 24. Keputusan Arsitektur yang Harus Ditetapkan Sebelum Coding

Beberapa keputusan tidak boleh diasumsikan:

1.  Apakah satu tenant mewakili satu perusahaan, grup, atau organisasi?
2.  Apakah Superadmin hanya administrator tenant atau juga administrator
    platform?
3.  Apakah Finance mencakup full accounting atau dimulai dari payroll
    dan employee-related finance?
4.  Apakah satu pengguna dapat memiliki beberapa role dalam satu tenant?
5.  Apakah akses HR/Finance dibatasi sampai cabang dan departemen?
6.  Industri pertama apa yang menjadi target implementasi?
7.  Integrasi eksternal apa yang wajib pada versi pertama?
8.  Negara dan regulasi ketenagakerjaan/pajak mana yang harus didukung?
9.  Apakah payroll akan memproses pembayaran langsung atau hanya
    menghasilkan instruksi/status pembayaran?
10. Data historis apa yang tersedia untuk BI dan model prediksi?

Keputusan tersebut harus dicatat dalam Architecture Decision Records
(ADR) agar perubahan desain dapat dilacak.

------------------------------------------------------------------------

# 25. Definition of Done --- Backend

Backend satu modul dinyatakan selesai jika:

-   Domain dan aturan bisnis terdokumentasi.
-   Migration dan relasi database tersedia.
-   Validation dan business rules berjalan di server.
-   Authentication, permission, tenant scope, dan policy diterapkan.
-   API terdokumentasi.
-   Audit log tersedia untuk aksi penting.
-   Error response konsisten.
-   Unit dan feature tests lulus.
-   Integrasi queue dan scheduler diuji jika digunakan.
-   Tidak ada kebocoran data lintas tenant.
-   Logging tidak membocorkan secret atau data sensitif.
-   Dokumentasi konfigurasi dan deployment diperbarui.

------------------------------------------------------------------------

# 26. Catatan Implementasi Penting

Dokumen ini adalah blueprint backend seluruh aplikasi, bukan instruksi
untuk membuat semua tabel dan endpoint sekaligus.

Sebelum implementasi: - Validasi kebutuhan bisnis dengan pengguna. -
Finalisasi batas MVP. - Buat ERD per domain. - Buat API contract. - Buat
permission catalog. - Buat workflow/state diagrams. - Tentukan data
dictionary dan source mapping. - Implementasikan modul secara bertahap.

Jangan membuat dummy prediction seolah-olah merupakan hasil model nyata.
Jangan membuat financial report resmi jika fondasi transaksi akuntansi
belum lengkap. Jangan mengizinkan AI menjalankan query bebas ke
database. Seluruh keputusan penting harus memiliki validasi, jejak
audit, dan kontrol manusia yang sesuai.
