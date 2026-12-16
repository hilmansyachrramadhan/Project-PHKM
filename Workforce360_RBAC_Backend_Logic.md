# Workforce 360 --- RBAC Backend Logic Specification

**Dokumen:** Spesifikasi logika backend Role-Based Access Control
(RBAC)\
**Tahap:** Implementasi backend setelah UI/UX disepakati\
**Role awal:** HR, Finance, Superadmin\
**Arsitektur:** Multi-company / multi-tenant

------------------------------------------------------------------------

## 1. Tujuan

Dokumen ini menjelaskan bagaimana backend Workforce 360 mengautentikasi
pengguna, menentukan role, memeriksa permission, membatasi data
berdasarkan perusahaan/cabang/departemen, serta mencatat aktivitas
sensitif.

**Prinsip wajib:** UI hanya menyembunyikan atau menampilkan fitur.
Keamanan yang sebenarnya harus ditegakkan di backend pada setiap request
API.

## 2. Istilah

-   **Authentication:** memastikan identitas pengguna.
-   **Role:** kelompok tanggung jawab pengguna, misalnya HR atau
    Finance.
-   **Permission:** izin spesifik untuk melakukan aksi.
-   **Data Scope:** batas data yang boleh diakses pengguna.
-   **Tenant / Company:** organisasi atau perusahaan yang datanya
    dipisahkan.
-   **Policy:** aturan backend untuk memutuskan apakah aksi terhadap
    suatu resource diizinkan.
-   **Audit Log:** catatan aktivitas yang relevan untuk keamanan dan
    penelusuran.

## 3. Model Otorisasi

Gunakan kombinasi:

1.  RBAC untuk menentukan permission berdasarkan role.
2.  Data scope untuk membatasi baris data yang dapat diakses.
3.  Policy/ownership checks untuk memeriksa relasi pengguna dengan
    resource.
4.  Separation of Duties untuk memisahkan proses persiapan, persetujuan,
    dan pembayaran.

Keputusan akses harus memenuhi semua lapisan yang relevan. Memiliki
permission `employee.view` tidak berarti pengguna boleh melihat seluruh
karyawan di semua perusahaan.

## 4. Role Awal

### 4.1 HR

Tanggung jawab:

-   Mengelola data dan dokumen karyawan.
-   Mengelola organisasi, posisi, departemen, dan cabang sesuai
    kewenangan.
-   Mengelola rekrutmen, onboarding, absensi, jadwal, cuti, dan kinerja.
-   Menyiapkan atau memvalidasi data sumber payroll.

Batasan:

-   Tidak mengelola transaksi keuangan.
-   Tidak menjalankan pembayaran payroll.
-   Tidak mengelola user, role, permission, atau konfigurasi sistem.

### 4.2 Finance

Tanggung jawab:

-   Mengelola payroll dan proses keuangan.
-   Mengelola budget, expense, reimbursement, cash flow, serta laporan
    keuangan.
-   Memvalidasi data yang dibutuhkan untuk perhitungan dan pembayaran.

Batasan:

-   Tidak mengubah profil, jabatan, status, absensi, atau struktur
    organisasi karyawan.
-   Hanya dapat membaca atribut karyawan yang diperlukan untuk tugas
    Finance.
-   Tidak mengelola user, role, permission, atau konfigurasi sistem.

### 4.3 Superadmin

Tanggung jawab:

-   Mengelola seluruh modul dan konfigurasi platform.
-   Mengelola user, role, permission, tenant, dan integrasi.
-   Memiliki akses lintas modul sesuai kebijakan platform.
-   Melihat audit log.

Akses tinggi tidak menghilangkan kebutuhan audit. Perubahan akses,
penghapusan, dan tindakan sensitif harus tercatat.

## 5. Permission Naming Convention

Gunakan format:

`<module>.<resource>.<action>`

Contoh:

-   `hr.employee.view`
-   `hr.employee.create`
-   `hr.employee.update`
-   `hr.employee.delete`
-   `hr.attendance.view`
-   `hr.attendance.manage`
-   `finance.payroll.view`
-   `finance.payroll.calculate`
-   `finance.payroll.approve`
-   `finance.payroll.pay`
-   `finance.budget.manage`
-   `finance.report.export`
-   `admin.user.manage`
-   `admin.role.manage`
-   `admin.permission.manage`
-   `admin.audit.view`
-   `admin.system.manage`

Permission harus granular. Hindari mengandalkan satu permission `manage`
untuk semua operasi jika ada aksi berisiko tinggi seperti approve, pay,
export, atau delete.

### 5.1 Katalog Permission Awal

  -----------------------------------------------------------------------
  Modul                               Permission contoh
  ----------------------------------- -----------------------------------
  Employee                            `hr.employee.view`, `create`,
                                      `update`, `delete`

  Organization                        `hr.organization.view`, `manage`

  Recruitment                         `hr.recruitment.view`, `manage`

  Attendance                          `hr.attendance.view`, `manage`,
                                      `correct`

  Scheduling                          `hr.schedule.view`, `manage`,
                                      `publish`

  Leave                               `hr.leave.view`, `review`,
                                      `approve`

  Performance                         `hr.performance.view`, `manage`

  Training                            `hr.training.view`, `manage`

  Payroll                             `finance.payroll.view`,
                                      `calculate`, `approve`, `pay`,
                                      `export`

  Budget                              `finance.budget.view`, `manage`,
                                      `approve`

  Expense                             `finance.expense.view`, `create`,
                                      `review`, `approve`, `pay`

  Reimbursement                       `finance.reimbursement.view`,
                                      `review`, `approve`, `pay`

  Financial Reports                   `finance.report.view`, `export`

  Users                               `admin.user.view`, `manage`,
                                      `deactivate`

  Roles                               `admin.role.view`, `manage`

  Permissions                         `admin.permission.view`, `manage`

  Audit                               `admin.audit.view`, `export`

  System                              `admin.system.manage`
  -----------------------------------------------------------------------

Dalam implementasi, setiap permission harus memiliki nama lengkap yang
unik. Tabel di atas menyingkat prefix untuk keterbacaan.

## 6. Matriks Default Permission

Matriks ini adalah baseline awal, bukan pengganti pemeriksaan data
scope.

  -----------------------------------------------------------------------
  Kapabilitas                    HR            Finance         Superadmin
  -------------- ------------------ ------------------ ------------------
  Kelola data                    Ya              Tidak                 Ya
  karyawan                                             

  Baca atribut         Sesuai tugas           Terbatas                 Ya
  karyawan untuk                                       
  payroll                                              

  Kelola                         Ya              Tidak                 Ya
  organisasi                                           

  Kelola absensi                 Ya      Baca terbatas                 Ya
  dan jadwal                                           

  Kelola cuti                    Ya              Tidak                 Ya

  Siapkan data                   Ya                 Ya                 Ya
  payroll                                              

  Hitung payroll       Tidak secara                 Ya                 Ya
                            default                    

  Setujui              Tidak secara   Sesuai kebijakan        Ya / sesuai
  payroll                   default                             kebijakan

  Proses                      Tidak  Sesuai kewenangan        Ya / sesuai
  pembayaran                                                    kebijakan

  Kelola budget               Tidak                 Ya                 Ya
  dan expense                                          

  Lihat laporan               Tidak                 Ya                 Ya
  keuangan                                             

  Kelola user                 Tidak              Tidak                 Ya
  dan role                                             

  Kelola                      Tidak              Tidak                 Ya
  konfigurasi                                          
  sistem                                               

  Lihat audit         Terbatas jika      Terbatas jika                 Ya
  log sistem              diizinkan          diizinkan 
  -----------------------------------------------------------------------

Jangan memberi HR dan Finance akses yang tidak dibutuhkan hanya karena
mereka bekerja dalam satu aplikasi.

## 7. Data Scope

Permission menjawab **aksi apa** yang boleh dilakukan. Data scope
menjawab **data mana** yang boleh disentuh.

### 7.1 Jenis Scope

-   `tenant`: seluruh data dalam perusahaan/tenant.
-   `company`: perusahaan tertentu.
-   `branch`: cabang tertentu.
-   `department`: departemen tertentu.
-   `assigned`: hanya data yang ditugaskan kepada pengguna.

### 7.2 Contoh

HR Cabang Jakarta:

-   Memiliki `hr.employee.view` dan `hr.employee.update`.
-   Scope hanya cabang Jakarta.
-   Tidak boleh membaca atau mengubah karyawan cabang Bandung.

Finance perusahaan A:

-   Memiliki permission Finance untuk tenant perusahaan A.
-   Tidak boleh membaca payroll perusahaan B.

Superadmin platform:

-   Memiliki akses administratif lintas tenant hanya jika akun dan
    kebijakan platform memang mengizinkannya.
-   Seluruh akses lintas tenant harus tercatat dan dapat diaudit.

### 7.3 Aturan Implementasi

-   Jangan menerima `tenant_id` dari request sebagai bukti otorisasi.
-   Ambil konteks tenant dari identitas dan keanggotaan pengguna yang
    telah diverifikasi.
-   Terapkan scope pada query database sebelum data diambil.
-   Terapkan pemeriksaan yang sama pada detail, list, export, download,
    dan endpoint pencarian.
-   Cegah IDOR: mengganti ID pada URL tidak boleh membuka data milik
    scope lain.

## 8. Rancangan Database

Skema konseptual berikut dapat disesuaikan dengan database dan pola
migration proyek.

### 8.1 Tabel Inti

#### `users`

-   `id`
-   `name`
-   `email`
-   `password`
-   `status`
-   `created_at`
-   `updated_at`

#### `tenants`

-   `id`
-   `name`
-   `status`
-   `created_at`
-   `updated_at`

#### `user_tenant_memberships`

-   `id`
-   `user_id`
-   `tenant_id`
-   `status`
-   `created_at`
-   `updated_at`

#### `roles`

-   `id`
-   `name` --- misalnya `hr`, `finance`, `superadmin`
-   `display_name`
-   `description`
-   `is_system`
-   `tenant_id` --- nullable untuk role platform global jika dibutuhkan
-   `created_at`
-   `updated_at`

#### `permissions`

-   `id`
-   `name` --- contoh `hr.employee.view`
-   `module`
-   `description`
-   `created_at`
-   `updated_at`

#### `role_permissions`

-   `id`
-   `role_id`
-   `permission_id`
-   `created_at`

Tambahkan unique constraint pada pasangan `role_id` dan `permission_id`.

#### `user_roles`

-   `id`
-   `user_id`
-   `role_id`
-   `tenant_id`
-   `created_at`

Tambahkan unique constraint sesuai aturan apakah satu pengguna boleh
memiliki beberapa role dalam satu tenant.

#### `user_data_scopes`

-   `id`
-   `user_id`
-   `tenant_id`
-   `scope_type`
-   `scope_id` --- nullable untuk scope seluruh tenant
-   `created_at`
-   `updated_at`

#### `audit_logs`

-   `id`
-   `tenant_id`
-   `actor_user_id`
-   `action`
-   `resource_type`
-   `resource_id`
-   `before_data`
-   `after_data`
-   `reason`
-   `ip_address`
-   `user_agent`
-   `created_at`

Simpan hanya data audit yang diperlukan. Redaksi password, token,
credential, dan informasi rahasia dari payload log.

### 8.2 Relasi

-   User dapat memiliki membership pada satu atau beberapa tenant.
-   User memperoleh role melalui `user_roles` dalam konteks tenant.
-   Role memiliki banyak permission melalui `role_permissions`.
-   User memiliki satu atau beberapa data scope.
-   Perubahan role, permission, dan scope menghasilkan audit log.

Jika kebutuhan produk menetapkan satu role per pengguna per tenant,
enforce aturan tersebut dengan unique constraint dan validasi backend.

## 9. Alur Request Backend

Setiap request yang dilindungi harus melewati alur:

1.  Autentikasi token/session.
2.  Pastikan akun aktif.
3.  Resolve tenant aktif dari membership yang sah.
4.  Resolve role pengguna dalam tenant tersebut.
5.  Periksa permission yang dibutuhkan endpoint.
6.  Terapkan data scope pada query.
7.  Periksa policy/ownership terhadap resource.
8.  Jalankan aksi.
9.  Catat audit log jika aksi termasuk aktivitas yang wajib dicatat.
10. Kembalikan response tanpa membocorkan data di luar izin.

Jika salah satu pemeriksaan gagal, hentikan request.

### 9.1 Status HTTP

-   `401 Unauthorized`: pengguna belum terautentikasi atau kredensial
    tidak valid.
-   `403 Forbidden`: pengguna terautentikasi tetapi tidak memiliki izin.
-   `404 Not Found`: resource tidak ditemukan atau sengaja disamarkan
    karena berada di luar scope.
-   `422 Unprocessable Entity`: input tidak lolos validasi.
-   `409 Conflict`: konflik status atau perubahan data.

## 10. Contoh Logika Endpoint

  -------------------------------------------------------------------------------------------
  Endpoint                           Permission minimum            Scope
  ---------------------------------- ----------------------------- --------------------------
  `GET /api/employees`               `hr.employee.view`            Tenant/cabang/departemen

  `POST /api/employees`              `hr.employee.create`          Tenant yang aktif

  `PATCH /api/employees/{id}`        `hr.employee.update`          Resource harus berada
                                                                   dalam scope

  `GET /api/payroll`                 `finance.payroll.view`        Tenant yang aktif

  `POST /api/payroll/calculate`      `finance.payroll.calculate`   Periode dan tenant yang
                                                                   diizinkan

  `POST /api/payroll/{id}/approve`   `finance.payroll.approve`     Periode dan status harus
                                                                   valid

  `POST /api/payroll/{id}/pay`       `finance.payroll.pay`         Harus lolos aturan
                                                                   pembayaran

  `GET /api/admin/users`             `admin.user.view`             Scope administrasi yang
                                                                   diizinkan

  `PATCH /api/admin/roles/{id}`      `admin.role.manage`           Role harus berada dalam
                                                                   konteks yang diizinkan

  `GET /api/admin/audit-logs`        `admin.audit.view`            Tenant atau scope audit
                                                                   yang diizinkan
  -------------------------------------------------------------------------------------------

Setiap endpoint harus memvalidasi input, status resource, tenant, scope,
dan permission. Jangan mengandalkan pemeriksaan frontend.

## 11. Contoh Logika Laravel

Contoh berikut bersifat ilustratif. Nama model, relasi, middleware, dan
struktur tabel perlu disesuaikan dengan proyek.

### 11.1 Middleware Permission

``` php
public function handle($request, Closure $next, string $permission)
{
    $user = $request->user();

    if (!$user || $user->status !== 'active') {
        abort(401);
    }

    $tenantId = app(CurrentTenant::class)->id();

    if (!$tenantId || !$user->tenants()->whereKey($tenantId)->exists()) {
        abort(403);
    }

    $hasPermission = $user->roles()
        ->wherePivot('tenant_id', $tenantId)
        ->whereHas('permissions', function ($query) use ($permission) {
            $query->where('name', $permission);
        })
        ->exists();

    if (!$hasPermission) {
        abort(403, 'Anda tidak memiliki izin untuk melakukan tindakan ini.');
    }

    return $next($request);
}
```

Contoh registrasi route:

``` php
Route::get('/employees', [EmployeeController::class, 'index'])
    ->middleware('permission:hr.employee.view');

Route::post('/employees', [EmployeeController::class, 'store'])
    ->middleware('permission:hr.employee.create');
```

Pastikan `CurrentTenant` hanya menetapkan tenant berdasarkan konteks
membership yang sudah diverifikasi, bukan nilai request yang belum
dipercaya.

### 11.2 Data Scope Query

``` php
$query = Employee::query()
    ->where('tenant_id', $tenantId);

$scope = $user->dataScopes()
    ->where('tenant_id', $tenantId)
    ->get();

if (!$scope->contains(fn ($item) => $item->scope_type === 'tenant')) {
    $branchIds = $scope
        ->where('scope_type', 'branch')
        ->pluck('scope_id');

    $departmentIds = $scope
        ->where('scope_type', 'department')
        ->pluck('scope_id');

    $query->where(function ($builder) use ($branchIds, $departmentIds) {
        if ($branchIds->isNotEmpty()) {
            $builder->whereIn('branch_id', $branchIds);
        }

        if ($departmentIds->isNotEmpty()) {
            $builder->orWhereIn('department_id', $departmentIds);
        }
    });
}

$employees = $query->paginate(20);
```

Kode di atas hanya ilustrasi. Implementasi sebenarnya harus menangani
scope `assigned`, kombinasi scope, hierarki departemen, dan aturan akses
yang tidak boleh menghasilkan query terlalu luas. Hindari kondisi `OR`
yang dapat melewati filter tenant.

### 11.3 Policy

Gunakan Laravel Policy untuk memeriksa akses terhadap resource tertentu,
misalnya memastikan karyawan yang akan diubah masih berada dalam tenant
dan scope pengguna.

Jangan hanya memeriksa permission di middleware untuk endpoint yang
mengakses satu resource berdasarkan ID.

## 12. Payroll dan Separation of Duties

Payroll adalah proses lintas HR dan Finance sehingga perlu status dan
tanggung jawab yang jelas.

Alur status contoh:

`draft` → `prepared` → `calculated` → `validated` → `approved` →
`payment_processing` → `paid`

Aturan:

1.  HR menyiapkan dan memvalidasi data kepegawaian, absensi, lembur, dan
    komponen HR.
2.  Finance menghitung payroll dan memvalidasi nominal.
3.  Approver yang berwenang menyetujui payroll.
4.  Finance memproses pembayaran setelah status dan otorisasi valid.
5.  Sistem menyimpan hasil perhitungan, versi data, waktu, pelaku, dan
    status pembayaran.

Aturan tambahan:

-   Pengguna tidak boleh menyetujui transaksi yang dilarang oleh
    kebijakan konflik kepentingan.
-   Perubahan data sumber setelah perhitungan harus memicu kalkulasi
    ulang atau proses revisi yang tercatat.
-   Payroll yang sudah dibayar tidak boleh diedit langsung; gunakan
    mekanisme koreksi/adjustment.
-   Pisahkan permission `calculate`, `approve`, dan `pay`.
-   Jangan menganggap Superadmin selalu menjadi approver bisnis.
    Approval harus mengikuti kebijakan organisasi.

## 13. Superadmin dan Akses Lintas Tenant

Tentukan dengan tegas apakah Superadmin merupakan:

-   **Tenant Superadmin:** administrator untuk satu perusahaan/tenant.
-   **Platform Superadmin:** administrator platform dengan akses lintas
    tenant.

Jangan menyamakan keduanya secara implisit. Jika keduanya dibutuhkan,
buat role dan guard/policy terpisah, misalnya `tenant_superadmin` dan
`platform_superadmin`.

Akses lintas tenant harus:

-   Diberikan hanya kepada akun yang memang berwenang.
-   Menggunakan autentikasi kuat dan MFA jika tersedia.
-   Memerlukan alasan untuk tindakan sensitif.
-   Dicatat dalam audit log.
-   Tidak digunakan sebagai jalan pintas untuk mengabaikan validasi
    bisnis.

## 14. Audit Log

Catat sekurang-kurangnya:

-   Login gagal/berhasil untuk kebutuhan keamanan.
-   Penambahan, perubahan, dan penonaktifan user.
-   Perubahan role, permission, dan data scope.
-   Perubahan data karyawan yang sensitif.
-   Perubahan payroll dan komponen pembayaran.
-   Approval dan penolakan.
-   Ekspor laporan sensitif.
-   Akses administratif lintas tenant.
-   Penghapusan atau koreksi data penting.

Audit log harus append-only untuk pengguna aplikasi biasa. Lindungi log
dari perubahan tidak sah dan jangan menyimpan password, token, atau
credential.

## 15. Keamanan Tambahan

-   Terapkan least privilege: berikan izin minimum yang dibutuhkan.
-   Gunakan MFA untuk Superadmin dan aksi berisiko tinggi jika tersedia.
-   Rate-limit endpoint autentikasi dan administrasi.
-   Validasi semua input di backend.
-   Gunakan CSRF protection untuk session-based web app.
-   Gunakan HTTPS.
-   Lindungi export dan download file dengan permission dan scope yang
    sama seperti halaman detail.
-   Gunakan soft delete atau mekanisme arsip untuk data penting sesuai
    kebijakan retensi.
-   Gunakan transaksi database untuk perubahan role/permission yang
    saling terkait.
-   Invalidasi cache permission setelah perubahan role atau permission.
-   Jangan pernah mempercayai role atau permission yang dikirim dari
    frontend.

## 16. Pengujian Wajib

### HR

-   HR dapat melihat dan mengelola karyawan sesuai scope.
-   HR tidak dapat mengakses endpoint pembayaran payroll.
-   HR tidak dapat mengelola role atau permission.
-   HR Cabang Jakarta tidak dapat membaca karyawan Cabang Bandung.
-   HR tidak dapat mengubah data tenant lain dengan mengganti ID.

### Finance

-   Finance dapat mengakses payroll sesuai scope.
-   Finance tidak dapat mengubah profil atau absensi karyawan.
-   Finance hanya dapat membaca atribut personal yang diperlukan.
-   Finance tidak dapat mengelola user dan role.
-   Finance tidak dapat melihat laporan keuangan tenant lain.

### Superadmin

-   Superadmin tenant dapat mengelola data dalam tenant yang ditugaskan.
-   Platform Superadmin hanya dapat lintas tenant jika role khusus
    tersebut diberikan.
-   Perubahan permission selalu menghasilkan audit log.
-   Aksi sensitif mengikuti konfirmasi dan aturan approval.

### Semua Role

-   Pengguna nonaktif tidak dapat menggunakan API.
-   Request tanpa autentikasi menghasilkan 401.
-   Request tanpa permission menghasilkan 403.
-   Resource di luar scope tidak dapat diakses melalui list, detail,
    export, atau download.
-   Perubahan role segera memperbarui otorisasi, termasuk cache.
-   Tidak ada kebocoran data melalui pesan error atau response API.

## 17. Urutan Implementasi Backend

1.  Definisikan tenant dan membership pengguna.
2.  Buat migration tabel roles, permissions, pivot, data scopes, dan
    audit logs.
3.  Seed role dan permission awal.
4.  Implementasikan autentikasi dan current tenant resolver.
5.  Implementasikan middleware permission.
6.  Implementasikan data scope query dan policy resource.
7.  Lindungi seluruh route API.
8.  Implementasikan workflow payroll dan separation of duties.
9.  Implementasikan audit logging.
10. Tambahkan automated tests untuk setiap role, permission, tenant, dan
    scope.
11. Uji endpoint list, detail, export, download, dan aksi sensitif.
12. Lakukan security review sebelum production.

## 18. Kriteria Selesai

RBAC dianggap siap apabila:

-   Setiap endpoint terlindungi oleh autentikasi dan otorisasi yang
    sesuai.
-   HR, Finance, dan Superadmin memiliki permission yang terdefinisi.
-   Data scope bekerja pada seluruh jalur akses data.
-   Isolasi antar-tenant teruji.
-   Workflow payroll memisahkan persiapan, perhitungan, persetujuan, dan
    pembayaran.
-   Perubahan akses tercatat di audit log.
-   Automated tests membuktikan akses yang diizinkan maupun yang
    ditolak.
-   UI tidak menjadi satu-satunya lapisan keamanan.
