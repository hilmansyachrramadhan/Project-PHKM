export interface NavRouteItem {
  path: string;
  label: string;
  group: string;
  icon: string;
  stitchSlug: string;
  permission?: string;
}

export const NAV_ITEMS: NavRouteItem[] = [
  // Ringkasan (#23)
  { path: '/', label: 'Ringkasan Eksekutif', group: 'Ringkasan', icon: 'dashboard', stitchSlug: 'ringkasan_eksekutif_workforce_360', permission: 'analytics.dashboard.view' },

  // Pusat Intelijen & Analitik (#7, #2, #1, #3, #19, #16, #15, #17, #18, #24)
  { path: '/intelijen-cabang', label: 'Intelijen Cabang', group: 'Pusat Intelijen', icon: 'apartment', stitchSlug: 'intelijen_cabang_organisasi_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/akar-masalah-cabang', label: 'Akar Masalah Cabang', group: 'Pusat Intelijen', icon: 'troubleshoot', stitchSlug: 'analisis_akar_masalah_cabang_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/analis-ai', label: 'Analis Data AI', group: 'Pusat Intelijen', icon: 'chat_spark', stitchSlug: 'analis_data_ai_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/deteksi-anomali', label: 'Deteksi Anomali', group: 'Pusat Intelijen', icon: 'warning', stitchSlug: 'deteksi_anomali_operasional_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/prediksi-turnover', label: 'Prediksi Turnover', group: 'Pusat Intelijen', icon: 'person_off', stitchSlug: 'prediksi_turnover_karyawan_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/peramalan-sdm', label: 'Peramalan Kebutuhan SDM', group: 'Pusat Intelijen', icon: 'groups_2', stitchSlug: 'peramalan_kebutuhan_sdm_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/peramalan-gaji', label: 'Peramalan Biaya Gaji', group: 'Pusat Intelijen', icon: 'payments', stitchSlug: 'peramalan_biaya_penggajian_workforce_360', permission: 'finance.payroll.view' },
  { path: '/peramalan-produktivitas', label: 'Peramalan Produktivitas', group: 'Pusat Intelijen', icon: 'trending_up', stitchSlug: 'peramalan_produktivitas_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/prediksi-kinerja-cabang', label: 'Prediksi Kinerja Cabang', group: 'Pusat Intelijen', icon: 'query_stats', stitchSlug: 'prediksi_kinerja_cabang_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/segmentasi-tenaga-kerja', label: 'Segmentasi Tenaga Kerja', group: 'Pusat Intelijen', icon: 'bubble_chart', stitchSlug: 'segmentasi_tenaga_kerja_workforce_360', permission: 'analytics.dashboard.view' },

  // Tenaga Kerja (#4, #20, #26, #9, #22, #14, #12, #8, #11)
  { path: '/karyawan', label: 'Direktori Karyawan', group: 'Tenaga Kerja', icon: 'groups', stitchSlug: 'direktori_karyawan_workforce_360', permission: 'hr.employee.view' },
  { path: '/profil-karyawan', label: 'Profil Karyawan', group: 'Tenaga Kerja', icon: 'badge', stitchSlug: 'profil_karyawan_workforce_360', permission: 'hr.employee.view' },
  { path: '/struktur-organisasi', label: 'Struktur Organisasi', group: 'Tenaga Kerja', icon: 'account_tree', stitchSlug: 'struktur_organisasi_workforce_360', permission: 'hr.organization.view' },
  { path: '/posisi-jabatan', label: 'Posisi & Jabatan', group: 'Tenaga Kerja', icon: 'work', stitchSlug: 'manajemen_posisi_jabatan_workforce_360', permission: 'hr.organization.view' },
  { path: '/rekrutmen', label: 'Rekrutmen & Talenta', group: 'Tenaga Kerja', icon: 'person_add', stitchSlug: 'rekrutmen_talenta_workforce_360', permission: 'hr.recruitment.view' },
  { path: '/penjadwalan-shift', label: 'Penjadwalan & Shift', group: 'Tenaga Kerja', icon: 'calendar_month', stitchSlug: 'penjadwalan_kalender_shift_workforce_360', permission: 'hr.schedule.view' },
  { path: '/kehadiran-lembur', label: 'Kehadiran & Lembur', group: 'Tenaga Kerja', icon: 'fact_check', stitchSlug: 'pemantauan_kehadiran_lembur_workforce_360', permission: 'hr.attendance.view' },
  { path: '/manajemen-cuti', label: 'Manajemen Cuti', group: 'Tenaga Kerja', icon: 'event_available', stitchSlug: 'manajemen_cuti_persetujuan_workforce_360', permission: 'hr.leave.view' },
  { path: '/pelatihan-kompetensi', label: 'Pelatihan & Kompetensi', group: 'Tenaga Kerja', icon: 'school', stitchSlug: 'pelatihan_kompetensi_workforce_360', permission: 'hr.training.view' },

  // Penggajian & Keuangan (#21, #25, #10)
  { path: '/proses-penggajian', label: 'Proses & Validasi Payroll', group: 'Penggajian & Keuangan', icon: 'account_balance_wallet', stitchSlug: 'proses_validasi_penggajian_workforce_360', permission: 'finance.payroll.view' },
  { path: '/struktur-gaji', label: 'Struktur Gaji & Pajak', group: 'Penggajian & Keuangan', icon: 'receipt_long', stitchSlug: 'struktur_gaji_lembur_pajak_workforce_360', permission: 'finance.budget.view' },
  { path: '/slip-gaji', label: 'Manajemen Slip Gaji', group: 'Penggajian & Keuangan', icon: 'description', stitchSlug: 'manajemen_slip_gaji_workforce_360', permission: 'finance.payroll.view' },

  // Master Data
  { path: '/master-data', label: 'Master Data Menu & Inti', group: 'Master Data', icon: 'dataset', stitchSlug: 'master_data', permission: 'hr.organization.view' },
  { path: '/master-karyawan', label: 'Master Data Karyawan', group: 'Master Data', icon: 'badge', stitchSlug: 'master_karyawan', permission: 'hr.employee.view' },

  // Platform Data & ML (#6, #27, #5, #13)
  { path: '/integrasi-api', label: 'Integrasi & Koneksi API', group: 'Platform Data & ML', icon: 'sync', stitchSlug: 'integrasi_data_koneksi_api_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/wizard-impor', label: 'Wizard Impor Data', group: 'Platform Data & ML', icon: 'upload_file', stitchSlug: 'wizard_impor_kualitas_data_workforce_360', permission: 'hr.employee.create' },
  { path: '/gudang-data', label: 'Gudang Data & Feature Store', group: 'Platform Data & ML', icon: 'database', stitchSlug: 'gudang_data_feature_store_model_registry_workforce_360', permission: 'analytics.dashboard.view' },
  { path: '/pemantauan-model', label: 'Pemantauan Model ML', group: 'Platform Data & ML', icon: 'model_training', stitchSlug: 'pemantauan_model_ml_workforce_360', permission: 'analytics.dashboard.view' },

  // Pengaturan Akses RBAC (Superadmin)
  { path: '/pengaturan-akses', label: 'Pengaturan Akses (RBAC)', group: 'Pengaturan Akses', icon: 'admin_panel_settings', stitchSlug: 'rbac_ui_ux', permission: 'admin.role.view' },
];
