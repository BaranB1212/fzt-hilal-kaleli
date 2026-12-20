-- ============================================================================
-- Fzt. Hilal Kaleli — Fizyoterapi & Online Danışmanlık Platformu
-- Supabase (PostgreSQL) Ücretsiz Bulut Veritabanı Şeması
-- Kurulum: Supabase Dashboard -> SQL Editor -> New Query -> Yapıştır & Run
-- ============================================================================

-- 1. Klinik Ayarları
create table if not exists public.clinic_settings (
  id text primary key default 'default',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Danışmanlık Paketleri
create table if not exists public.service_packages (
  id text primary key,
  data jsonb not null,
  show_in_patient_form boolean not null default true,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 3. Danışanlar (Ana Dosya — Anamnez, Takipler, Programlar, Ödemeler, Aktiviteler)
create table if not exists public.patients (
  id text primary key,
  token text unique not null,
  full_name text not null,
  phone text default '',
  status text not null default 'aktif',
  data jsonb not null,
  last_patient_activity_at timestamptz,
  last_clinician_touch_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_patients_token on public.patients(token);

-- 4. Özel Fizyoterapist Egzersizleri (Hilal Hanım'ın kendi ekledikleri)
create table if not exists public.custom_exercises (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

-- 5. Row Level Security (RLS)
alter table public.clinic_settings enable row level security;
alter table public.service_packages enable row level security;
alter table public.patients enable row level security;
alter table public.custom_exercises enable row level security;

-- NOT: Başlangıçta hızlı ve sorunsuz kurulum için anon/authenticated erişim politikaları.
-- Üretimde Supabase Auth (Email+Şifre) açtığınızda "to authenticated" olarak daraltabilir,
-- danışan linkleri için token bazlı RPC fonksiyonlarını kullanabilirsiniz.

create policy "settings_all" on public.clinic_settings
  for all using (true) with check (true);

create policy "packages_all" on public.service_packages
  for all using (true) with check (true);

create policy "patients_all" on public.patients
  for all using (true) with check (true);

create policy "custom_exercises_all" on public.custom_exercises
  for all using (true) with check (true);

-- 6. Danışan Token ile Güvenli Okuma RPC (İsteğe bağlı sıkılaştırılmış mod için)
create or replace function public.get_patient_by_token(p_token text)
returns jsonb
language sql
security definer
as $$
  select data from public.patients where token = p_token limit 1;
$$;
