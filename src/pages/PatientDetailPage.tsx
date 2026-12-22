import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Brain,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Dumbbell,
  ExternalLink,
  FileText,
  FolderUp,
  HeartHandshake,
  ImagePlus,
  Layers,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ClinicSettings,
  DailyLifeItem,
  ExerciseItem,
  ExerciseProgram,
  FollowUpEntry,
  MessageAttachment,
  Patient,
  PatientMessage,
  PatientNotification,
  PaymentRecord,
  ProgramExercise,
  ServicePackage,
  UploadedImage,
  CLINICAL_CONDITION_META,
} from '../types/clinic';
import {
  appendActivity,
  buildWhatsAppUrl,
  compressImageFile,
  daysSince,
  findPatientByToken,
  formatDateTr,
  formatRelativeTr,
  generateId,
  getShareLink,
} from '../lib/storage';
import { BodyMap, type PainLevel } from '../components/BodyMap';
import { sendWebPush } from '../lib/deviceNotifications';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { ReportMode } from '../components/PrintableReport';
import { AdherenceStreakCard } from '../components/AdherenceStreakCard';
import { PostureCompareStudio } from '../components/PostureCompareStudio';
import { ClinicalScalesSection } from '../components/ClinicalScalesSection';
import { PatientPackagesSection, getExerciseAccessState } from '../components/PatientPackagesSection';
import { PatientDailyLifeTab } from '../components/PatientDailyLifeTab';
import { ClinicChatPanel } from '../components/ClinicChatPanel';
import {
  MediaPreviewModal,
  PreviewableMedia,
  downloadOrShareDataUrl,
  isPdfMedia,
} from '../components/MediaPreviewModal';
import { ClinicalAnalysisResult, fixLegacyMojibake, runGeminiAnalysis, SuggestedPrescriptionItem } from '../lib/aiAssistant';
import { buildDicomSeriesSheets } from '../lib/dicomParser';
import { downloadPatientMediaZip, uploadPatientFilesToDrive } from '../lib/driveBackup';
import {
  CLINICAL_TEMPLATES,
  ClinicalTemplate,
  loadCustomTemplates,
  saveCustomTemplates,
} from '../data/clinicalTemplates';

interface PatientDetailPageProps {
  patient: Patient;
  packages: ServicePackage[];
  exercises: ExerciseItem[];
  dailyLifeItems?: DailyLifeItem[];
  settings: ClinicSettings;
  onUpdatePatient: (next: Patient, options?: { forceFields?: (keyof Patient)[] }) => Promise<boolean | void>;
  onDeletePatient: (id: string) => Promise<void>;
  onBack: () => void;
  onOpenReport: (mode: ReportMode, patient: Patient, program?: ExerciseProgram) => void;
}

type TabId = 'ozet' | 'anamnez' | 'program' | 'gunluk' | 'takip' | 'mesaj' | 'ai' | 'odeme';

export const PatientDetailPage: React.FC<PatientDetailPageProps> = ({
  patient,
  packages,
  exercises,
  dailyLifeItems = [],
  settings,
  onUpdatePatient,
  onDeletePatient,
  onBack,
  onOpenReport,
}) => {
  const [tab, setTab] = useState<TabId>('ozet');
  const [copiedKey, setCopiedKey] = useState('');
  const [quickNote, setQuickNote] = useState(patient.quickClinicianNote || '');
  const [previewMedia, setPreviewMedia] = useState<PreviewableMedia | null>(null);
  const [mediaArchiveBusy, setMediaArchiveBusy] = useState(false);
  const [mediaArchiveMsg, setMediaArchiveMsg] = useState('');
  const [chatSending, setChatSending] = useState(false);

  const unreadPatientMsgCount = useMemo(
    () => (patient.messages || []).filter((m) => m.sender === 'danisan' && !m.readByClinicianAt).length,
    [patient.messages]
  );

  const handleClinicianMarkRead = React.useCallback(async () => {
    const msgs = patient.messages || [];
    const now = new Date().toISOString();
    let changed = false;
    const nextMsgs = msgs.map((m) => {
      if (m.sender === 'danisan' && !m.readByClinicianAt) {
        changed = true;
        return { ...m, readByClinicianAt: now, read: true };
      }
      return m;
    });
    if (!changed) return;
    await onUpdatePatient({ ...patient, messages: nextMsgs });
  }, [patient, onUpdatePatient]);

  const handleClinicianSendMessage = React.useCallback(
    async ({ text, attachments }: { text: string; attachments: MessageAttachment[] }) => {
      setChatSending(true);
      try {
        const now = new Date().toISOString();
        const newMsg: PatientMessage = {
          id: generateId('msg'),
          sender: 'fizyoterapist',
          text,
          timestamp: now,
          attachments: attachments.length > 0 ? attachments : undefined,
        };
        const nextPatient = appendActivity(
          {
            ...patient,
            messages: [...(patient.messages || []), newMsg],
            lastClinicianTouchAt: now,
          },
          'fizyoterapist',
          'Danışanıma Danış üzerinden mesaj gönderdi',
          text
            ? text.slice(0, 90)
            : `${attachments.length} ek dosya/fotoğraf gönderdi`
        );
        await onUpdatePatient(nextPatient);
        if ((patient.pushSubscriptions || []).length > 0) {
          sendWebPush(patient.pushSubscriptions || [], {
            title: `${settings.clinicianName || 'Fzt. Hilal Kaleli'} — Yeni Mesaj`,
            body: text ? text.slice(0, 100) : `${attachments.length} yeni dosya/fotoğraf paylaştı.`,
            url: `/danis/${patient.token}`,
            tag: `chat-${patient.id}`,
          }).catch(() => {});
        }
      } finally {
        setChatSending(false);
      }
    },
    [patient, onUpdatePatient, settings.clinicianName]
  );

  // Program editor state (Taslak / Draft Modu: Kaydet = taslak olarak sakla, Gönder = danışana yayınla & bildirim gönder!)
  const canonicalizeProgramForCompare = (prg?: ExerciseProgram): string => {
    if (!prg) return '';
    return JSON.stringify({
      title: prg.title || '',
      phase: prg.phase || '',
      validWeeks: prg.validWeeks ?? 4,
      generalNotes: prg.generalNotes || '',
      warnings: prg.warnings || '',
      exercises: (prg.exercises || []).map((r) => ({
        id: r.id,
        exerciseId: r.exerciseId,
        exerciseName: r.exerciseName || '',
        region: r.region || '',
        block: r.block || 'ana',
        sets: r.sets || '',
        reps: r.reps || '',
        holdSeconds: r.holdSeconds || '',
        restSeconds: r.restSeconds || '',
        frequency: r.frequency || '',
        tempo: r.tempo || '',
        rpe: r.rpe || '',
        daysOfWeek: Array.isArray(r.daysOfWeek) ? r.daysOfWeek : [],
        instructions: Array.isArray(r.instructions) ? r.instructions : [],
        cautions: r.cautions || '',
        customNote: r.customNote || '',
      })),
    });
  };

  const liveProgram = patient.programs[0];
  const savedReferenceProgram = patient.draftProgram || liveProgram;
  const savedRefCanon = useMemo(
    () => canonicalizeProgramForCompare(savedReferenceProgram),
    [savedReferenceProgram]
  );
  const prevSavedRef = React.useRef<string>(savedRefCanon);
  const [draftProgram, setDraftProgram] = useState<ExerciseProgram | undefined>(savedReferenceProgram);
  const [programSaving, setProgramSaving] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftSavedNotice, setDraftSavedNotice] = useState<string | null>(null);
  const [programError, setProgramError] = useState<string | null>(null);
  const [programNotice, setProgramNotice] = useState<string | null>(null);
  const [lastPublishedChanges, setLastPublishedChanges] = useState<string[] | null>(null);
  const [exSearch, setExSearch] = useState('');
  const [pickerDomain, setPickerDomain] = useState<'all' | 'fizyoterapi' | 'postur' | 'hamilelik' | 'fitness'>('all');
  const [showPicker, setShowPicker] = useState(false);
  const [pickerConds, setPickerConds] = useState<string[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<ClinicalTemplate[]>(() => loadCustomTemplates());
  const [newTplName, setNewTplName] = useState('');

  const handleSaveCurrentAsTemplate = () => {
    if (!draftProgram || draftProgram.exercises.length === 0) return;
    const title = newTplName.trim() || draftProgram.title || 'Özel Klinik Protokol';
    const tpl: ClinicalTemplate = {
      id: generateId('ctpl'),
      title,
      badge: 'Fzt. Hilal Özel Şablon',
      phase: draftProgram.phase || 'Kişiye Özel Faz',
      validWeeks: draftProgram.validWeeks || 4,
      generalNotes: draftProgram.generalNotes || '',
      warnings: draftProgram.warnings || '',
      items: draftProgram.exercises.map((r) => ({
        exerciseId: r.exerciseId,
        block: r.block || 'ana',
        sets: r.sets,
        reps: r.reps,
        holdSeconds: r.holdSeconds || '2 sn',
        restSeconds: r.restSeconds || '45 sn',
        tempo: r.tempo || '2-2-3',
        rpe: r.rpe || 'RPE 6/10',
        frequency: r.frequency || 'Haftada 3 gün',
        daysOfWeek: r.daysOfWeek || ['Pzt', 'Çar', 'Cum'],
        customNote: r.customNote || '',
      })),
    };
    const next = [tpl, ...customTemplates];
    setCustomTemplates(next);
    saveCustomTemplates(next);
    setNewTplName('');
  };

  const handleDeleteCustomTemplate = (id: string) => {
    const next = customTemplates.filter((t) => t.id !== id);
    setCustomTemplates(next);
    saveCustomTemplates(next);
  };

  // Danışan değiştiğinde taslak programı ve lokal alanları senkronla
  useEffect(() => {
    const nextRef = patient.draftProgram || patient.programs[0];
    setDraftProgram(nextRef);
    prevSavedRef.current = canonicalizeProgramForCompare(nextRef);
    setDraftSavedNotice(null);
    setLastPublishedChanges(null);
    setQuickNote(patient.quickClinicianNote || '');
    setReportDraft(patient.clinicianReport || '');
    setCredUser(patient.username || '');
    setCredPass(patient.password || '');
  }, [patient.id]);

  // Bulut / Realtime / healPatientMedia / completedDates güncellemelerinde kullanıcı yerel düzenleme yapmıyorsa sessizce senkronla
  useEffect(() => {
    if (savedRefCanon === prevSavedRef.current) return;
    const localCanon = canonicalizeProgramForCompare(draftProgram);
    if (localCanon === prevSavedRef.current) {
      setDraftProgram(savedReferenceProgram);
      prevSavedRef.current = savedRefCanon;
    } else if (localCanon === savedRefCanon) {
      prevSavedRef.current = savedRefCanon;
    }
  }, [savedRefCanon, savedReferenceProgram, draftProgram]);

  // Canlı program ile taslak program arasındaki farkları çıkar
  const programDiffs = useMemo<string[]>(() => {
    if (!draftProgram) return [];
    const changes: string[] = [];
    if (!liveProgram) {
      if (draftProgram.exercises.length > 0) {
        changes.push(`Yeni egzersiz programı oluşturuldu (${draftProgram.exercises.length} egzersiz).`);
        draftProgram.exercises.forEach((e) => {
          changes.push(`+ Eklendi: ${e.exerciseName} (${e.sets} set × ${e.reps} tekrar)`);
        });
      }
      return changes;
    }
    if (draftProgram.title !== liveProgram.title) {
      changes.push(`Program başlığı güncellendi: "${draftProgram.title}"`);
    }
    if (draftProgram.phase !== liveProgram.phase) {
      changes.push(`Program fazı güncellendi: "${draftProgram.phase}"`);
    }
    if ((draftProgram.validWeeks ?? 4) !== (liveProgram.validWeeks ?? 4)) {
      changes.push(`Program süresi güncellendi: ${draftProgram.validWeeks ?? 4} hafta`);
    }
    if ((draftProgram.generalNotes || '') !== (liveProgram.generalNotes || '')) {
      changes.push('Genel uygulama notları güncellendi.');
    }
    if ((draftProgram.warnings || '') !== (liveProgram.warnings || '')) {
      changes.push('Önemli güvenlik uyarıları ve kısıtlar güncellendi.');
    }
    const prevMap = new Map(liveProgram.exercises.map((r) => [r.id, r]));
    const nextMap = new Map(draftProgram.exercises.map((r) => [r.id, r]));
    for (const r of draftProgram.exercises) {
      const old = prevMap.get(r.id);
      if (!old) {
        changes.push(`+ Yeni egzersiz eklendi: ${r.exerciseName} (${r.sets} set × ${r.reps} tekrar)`);
      } else {
        const parts: string[] = [];
        if (old.sets !== r.sets || old.reps !== r.reps) parts.push(`${r.sets} set × ${r.reps} tekrar`);
        if ((old.holdSeconds || '') !== (r.holdSeconds || '')) parts.push(`tutma: ${r.holdSeconds || '—'}`);
        if ((old.restSeconds || '') !== (r.restSeconds || '')) parts.push(`dinlenme: ${r.restSeconds || '—'}`);
        if ((old.frequency || '') !== (r.frequency || '')) parts.push(r.frequency || 'sıklık güncellendi');
        if ((old.tempo || '') !== (r.tempo || '')) parts.push(`tempo: ${r.tempo || '—'}`);
        if ((old.rpe || '') !== (r.rpe || '')) parts.push(`RPE: ${r.rpe || '—'}`);
        if (JSON.stringify(old.daysOfWeek || []) !== JSON.stringify(r.daysOfWeek || [])) {
          parts.push('günler güncellendi');
        }
        if (JSON.stringify(old.instructions || []) !== JSON.stringify(r.instructions || [])) {
          parts.push('yapılış adımları güncellendi');
        }
        if ((old.cautions || '') !== (r.cautions || '')) parts.push('dikkat uyarısı güncellendi');
        if ((old.customNote || '') !== (r.customNote || '')) parts.push('özel not güncellendi');
        if ((old.block || 'ana') !== (r.block || 'ana')) parts.push('bölüm değiştirildi');
        if (parts.length > 0) {
          changes.push(`✎ Güncellendi: ${r.exerciseName} (${parts.join(', ')})`);
        }
      }
    }
    for (const old of liveProgram.exercises) {
      if (!nextMap.has(old.id)) {
        changes.push(`- Programdan çıkarıldı: ${old.exerciseName}`);
      }
    }
    if (
      changes.length === 0 &&
      liveProgram.exercises.map((e) => e.id).join(',') !== draftProgram.exercises.map((e) => e.id).join(',')
    ) {
      changes.push('Egzersiz uygulama sırası yeniden düzenlendi.');
    }
    return changes;
  }, [draftProgram, liveProgram]);

  const hasPersistedDraft = Boolean(patient.draftProgram);
  const hasLocalUnsavedEdits = useMemo(() => {
    if (!draftProgram && !savedReferenceProgram) return false;
    if (!draftProgram || !savedReferenceProgram) return true;
    return canonicalizeProgramForCompare(draftProgram) !== savedRefCanon;
  }, [draftProgram, savedReferenceProgram, savedRefCanon]);
  const hasRealChangesVsLive = programDiffs.length > 0;
  const isProgramDirty = hasRealChangesVsLive || hasLocalUnsavedEdits || hasPersistedDraft;
  const activeProgram = draftProgram;

  // Follow-up clinician add state
  const [fuType, setFuType] = useState<'haftalik' | 'aylik'>('haftalik');
  const [fuVas, setFuVas] = useState(3);
  const [fuAdherence, setFuAdherence] = useState(90);
  const [fuEval, setFuEval] = useState('');
  const [fuWeight, setFuWeight] = useState('');
  const [fuPhotos, setFuPhotos] = useState<UploadedImage[]>([]);

  // AI state (persisted in patient.aiAnalyses so analyses NEVER vanish on navigation/refresh!)
  const [aiLoading, setAiLoading] = useState(false);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
  const [aiProgressText, setAiProgressText] = useState('');
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(
    patient.aiAnalyses?.[0]?.id || null
  );
  const [aiResult, setAiResult] = useState<ClinicalAnalysisResult | null>(
    (patient.aiAnalyses?.[0]?.result as ClinicalAnalysisResult) || null
  );
  const [reportDraft, setReportDraft] = useState(patient.clinicianReport || '');
  const [reportSavedToast, setReportSavedToast] = useState('');

  useEffect(() => {
    if (!aiLoading) {
      setAiElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setAiElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [aiLoading]);

  useEffect(() => {
    const list = patient.aiAnalyses || [];
    if (list.length === 0) {
      setSelectedAnalysisId(null);
      setAiResult(null);
      return;
    }
    const found = list.find((a) => a.id === selectedAnalysisId) || list[0];
    setSelectedAnalysisId(found.id);
    setAiResult(found.result as ClinicalAnalysisResult);
  }, [patient.id, patient.aiAnalyses?.length]);

  // Payment state (supports custom per-patient package + edit/delete!)
  const [payPkgId, setPayPkgId] = useState(patient.assignedPackageId || packages[0]?.id || 'custom');
  const [customPkgName, setCustomPkgName] = useState('');
  const [payAgreed, setPayAgreed] = useState(String(patient.agreedFee || packages[0]?.price || 3500));
  const [payPaid, setPayPaid] = useState('0');
  const [payMethod, setPayMethod] = useState<PaymentRecord['method']>('Havale / EFT');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNote, setPayNote] = useState('');
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);

  // Clinician reply message state
  const [replyText, setReplyText] = useState('');

  // Local credential edit state (prevents async Supabase race condition on keystroke!)
  const [credUser, setCredUser] = useState(patient.username || '');
  const [credPass, setCredPass] = useState(patient.password || '');
  const [credSavedMsg, setCredSavedMsg] = useState('');

  const handleSaveCredentials = async () => {
    const cleanUser = credUser.trim();
    const cleanPass = credPass.trim();
    if (!cleanUser || !cleanPass) return;
    await onUpdatePatient({ ...patient, username: cleanUser, password: cleanPass });
    setCredSavedMsg('Giriş bilgileri buluta kaydedildi ✓');
    setTimeout(() => setCredSavedMsg(''), 3000);
  };

  const handleSendClinicianReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    const msg = {
      id: generateId('msg'),
      sender: 'fizyoterapist' as const,
      text: replyText.trim(),
      timestamp: new Date().toISOString(),
      read: true,
    };
    const next = appendActivity(
      {
        ...patient,
        messages: [...(patient.messages || []), msg],
      },
      'fizyoterapist',
      'Danışan mesajına yanıt verdi',
      replyText.trim().slice(0, 70)
    );
    await onUpdatePatient(next);
    void sendWebPush(patient.pushSubscriptions, {
      title: `${settings.clinicianName || 'Fzt. Hilal Kaleli'} size mesaj gönderdi`,
      body: msg.text.slice(0, 120),
      url: `/danisan/${patient.token}`,
      tag: msg.id,
    });
    setReplyText('');
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  const handleTouchToday = async () => {
    const next = appendActivity(
      { ...patient, quickClinicianNote: quickNote },
      'fizyoterapist',
      'Danışan ile ilgilenildi / not güncellendi',
      quickNote ? quickNote.slice(0, 80) : undefined
    );
    await onUpdatePatient(next);
  };

  // Ensure a draft program exists
  const ensureProgram = (): ExerciseProgram => {
    if (draftProgram) return draftProgram;
    const now = new Date().toISOString();
    return {
      id: generateId('prg'),
      patientId: patient.id,
      title: `${patient.fullName} — Kişiye Özel Egzersiz Programı`,
      phase: 'Faz 1 — Ağrı Kontrolü & Temel Aktivasyon',
      createdAt: now,
      updatedAt: now,
      validWeeks: 4,
      generalNotes:
        'Hareketleri kontrollü ve nefesle uyumlu uygulayın. Ağrı 3/10 üzerine çıkarsa hareketi durdurup bana bildirin.',
      warnings: patient.anamnesis?.doctorRestrictions || 'Ani ve kontrolsüz zorlamalardan kaçının.',
      exercises: [],
    };
  };

  const dedupeProgramExercises = (list: ProgramExercise[]): ProgramExercise[] => {
    const seen = new Set<string>();
    const out: ProgramExercise[] = [];
    for (const r of list) {
      if (!r || !r.exerciseId) continue;
      if (seen.has(r.exerciseId)) continue;
      seen.add(r.exerciseId);
      out.push(r);
    }
    return out;
  };

  const duplicateExerciseCount = useMemo(() => {
    const list = draftProgram?.exercises || [];
    const seen = new Set<string>();
    let dups = 0;
    for (const r of list) {
      if (seen.has(r.exerciseId)) dups += 1;
      else seen.add(r.exerciseId);
    }
    return dups;
  }, [draftProgram?.exercises]);

  const handleCleanupDuplicates = () => {
    if (!draftProgram) return;
    const cleaned = dedupeProgramExercises(draftProgram.exercises);
    const removed = draftProgram.exercises.length - cleaned.length;
    if (removed > 0) {
      updateDraftProgram({ ...draftProgram, exercises: cleaned });
      setProgramNotice(`${removed} adet tekrarlanan egzersiz taslaktan temizlendi. Kaydetmek için "Taslağa Kaydet" veya "Kaydet ve Danışana Gönder" butonuna basın.`);
    }
  };

  // Taslak güncellemesi (Buluta / Danışana anında YAZMAZ!)
  const updateDraftProgram = (updatedPrg: ExerciseProgram) => {
    setDraftProgram(updatedPrg);
    setDraftSavedNotice(null);
    setProgramError(null);
    setLastPublishedChanges(null);
  };

  // Sadece taslak olarak buluta kaydet (Danışanın ekranı DEĞİŞMEZ ve bildirim GİTMEZ)
  const saveDraftProgram = async () => {
    if (!draftProgram) return;
    setDraftSaving(true);
    setProgramError(null);
    setProgramNotice(null);
    try {
      const now = new Date().toISOString();
      const cleanedExercises = dedupeProgramExercises(draftProgram.exercises);
      const stamped: ExerciseProgram = {
        ...draftProgram,
        exercises: cleanedExercises,
        updatedAt: now,
      };
      const latest = (await findPatientByToken(patient.token)) || patient;
      const next = appendActivity(
        {
          ...latest,
          draftProgram: stamped,
        },
        'fizyoterapist',
        'Egzersiz programı taslak olarak kaydedildi',
        `${stamped.exercises.length} egzersiz — danışana henüz gönderilmedi`
      );
      const ok = await onUpdatePatient(next, { forceFields: ['draftProgram'] });
      if (ok === false) {
        setProgramError('Taslak buluta kaydedilemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.');
        return;
      }
      setDraftProgram(stamped);
      prevSavedRef.current = canonicalizeProgramForCompare(stamped);
      setDraftSavedNotice('Program taslak olarak kaydedildi. Danışana henüz gönderilmedi.');
      setLastPublishedChanges(null);
    } finally {
      setDraftSaving(false);
    }
  };

  // Taslak değişikliklerini doğrudan kaydet, danışanın canlı programına yayınla ve SADECE kayıt başarılıysa bildirim gönder
  const publishDraftProgram = async () => {
    if (!draftProgram) return;
    if (!isProgramDirty && liveProgram) return;
    setProgramSaving(true);
    setProgramError(null);
    setProgramNotice(null);
    try {
      const now = new Date().toISOString();
      const cleanedExercises = dedupeProgramExercises(draftProgram.exercises);
      const stamped: ExerciseProgram = {
        ...draftProgram,
        exercises: cleanedExercises,
        updatedAt: now,
      };
      const effectiveChanges =
        programDiffs.length > 0 ? [...programDiffs] : ['Egzersiz programınız güncellendi.'];

      // Fetch latest patient row first so we don't clobber fresh patient messages/followUps/workoutLogs
      const latest = (await findPatientByToken(patient.token)) || patient;
      // Always place the newly published program at index 0 so portal & program pages always load it
      const nextPrograms = [
        stamped,
        ...latest.programs.filter((p) => p.id !== stamped.id),
      ];

      const notif: PatientNotification = {
        id: generateId('ntf'),
        createdAt: now,
        type: 'program_update',
        title: `${settings.clinicianName || 'Fzt. Hilal Kaleli'} egzersiz programınızda değişiklik yaptı`,
        summary: `${effectiveChanges.length} güncelleme yapıldı ve programınız yenilendi.`,
        changes: effectiveChanges,
        read: false,
      };

      const next = appendActivity(
        {
          ...latest,
          programs: nextPrograms,
          draftProgram: undefined,
          patientNotifications: [notif, ...(latest.patientNotifications || [])].slice(0, 30),
        },
        'fizyoterapist',
        `Egzersiz programı danışana gönderildi (${effectiveChanges.length} değişiklik)`,
        effectiveChanges.slice(0, 3).join(' • ')
      );

      const ok = await onUpdatePatient(next, {
        forceFields: ['programs', 'draftProgram', 'patientNotifications'],
      });
      if (ok === false) {
        setProgramError(
          'Program buluta kaydedilemedi, danışana gönderilmedi ve bildirim atılmadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.'
        );
        return;
      }
      void sendWebPush(latest.pushSubscriptions, {
        title: notif.title,
        body: notif.summary,
        url: `/danisan/${latest.token}?bildirim=1`,
        tag: notif.id,
      });
      setDraftProgram(stamped);
      prevSavedRef.current = canonicalizeProgramForCompare(stamped);
      setDraftSavedNotice(null);
      setProgramError(null);
      setLastPublishedChanges(effectiveChanges);
    } finally {
      setProgramSaving(false);
    }
  };

  const discardDraftProgram = async () => {
    setDraftProgram(liveProgram);
    prevSavedRef.current = canonicalizeProgramForCompare(liveProgram);
    setDraftSavedNotice(null);
    setProgramError(null);
    setProgramNotice(null);
    setLastPublishedChanges(null);
    if (patient.draftProgram) {
      const latest = (await findPatientByToken(patient.token)) || patient;
      await onUpdatePatient({ ...latest, draftProgram: undefined }, { forceFields: ['draftProgram'] });
    }
  };

  const addExerciseToProgram = (ex: ExerciseItem, preset?: Partial<ProgramExercise>) => {
    const prg = ensureProgram();
    if (prg.exercises.some((r) => r.exerciseId === ex.id)) {
      setProgramNotice(`"${ex.name}" zaten programda mevcut (tekrar eklenmedi).`);
      return;
    }
    const row: ProgramExercise = {
      id: generateId('pe'),
      exerciseId: ex.id,
      exerciseName: ex.name,
      region: ex.region,
      videoUrl: ex.videoUrl,
      gifUrl: ex.gifUrl,
      photoFrames: ex.photoFrames,
      svgAnimationType: ex.svgAnimationType,
      block: preset?.block || 'ana',
      sets: preset?.sets || '3',
      reps: preset?.reps || '12',
      holdSeconds: preset?.holdSeconds || '3 sn',
      restSeconds: preset?.restSeconds || '45 sn',
      tempo: preset?.tempo || '2-2-3',
      rpe: preset?.rpe || 'RPE 6/10',
      daysOfWeek: preset?.daysOfWeek || ['Pzt', 'Çar', 'Cum', 'Paz'],
      frequency: preset?.frequency || 'Haftada 4 gün',
      instructions: ex.instructions,
      cautions: ex.cautions,
      customNote: preset?.customNote || ex.clinicianNote || ex.instructions[0] || ex.cautions || '',
    };
    setProgramNotice(null);
    updateDraftProgram({ ...prg, exercises: [...prg.exercises, row] });
  };

  const applyClinicalTemplate = (tpl: ClinicalTemplate) => {
    const now = new Date().toISOString();
    const rows: ProgramExercise[] = tpl.items
      .map((item) => {
        const found = exercises.find((e) => e.id === item.exerciseId);
        if (!found) return null;
        return {
          id: generateId('pe'),
          exerciseId: found.id,
          exerciseName: found.name,
          region: found.region,
          videoUrl: found.videoUrl,
          gifUrl: found.gifUrl,
          photoFrames: found.photoFrames,
          block: item.block,
          sets: item.sets,
          reps: item.reps,
          holdSeconds: item.holdSeconds,
          restSeconds: item.restSeconds,
          tempo: item.tempo,
          rpe: item.rpe,
          daysOfWeek: item.daysOfWeek,
          frequency: item.frequency,
          instructions: found.instructions,
          cautions: found.cautions,
          customNote: item.customNote || found.clinicianNote || found.instructions[0] || '',
        } as ProgramExercise;
      })
      .filter((x): x is ProgramExercise => x !== null);

    const base = ensureProgram();
    updateDraftProgram({
      ...base,
      title: `${patient.fullName} — ${tpl.title}`,
      phase: tpl.phase,
      validWeeks: tpl.validWeeks,
      generalNotes: tpl.generalNotes,
      warnings: patient.anamnesis?.doctorRestrictions
        ? `${tpl.warnings} | Hekim Kısıtı: ${patient.anamnesis.doctorRestrictions}`
        : tpl.warnings,
      updatedAt: now,
      exercises: rows,
    });
    setShowTemplates(false);
  };

  const applyAiPrescription = (items: SuggestedPrescriptionItem[]) => {
    const base = ensureProgram();
    const existingIds = new Set(base.exercises.map((r) => r.exerciseId));
    const seenInBatch = new Set<string>();
    let skipped = 0;

    const rows: ProgramExercise[] = [];
    for (const item of items) {
      if (existingIds.has(item.exerciseId) || seenInBatch.has(item.exerciseId)) {
        skipped += 1;
        continue;
      }
      const found = exercises.find((e) => e.id === item.exerciseId);
      if (!found) continue;
      seenInBatch.add(item.exerciseId);
      rows.push({
        id: generateId('pe'),
        exerciseId: found.id,
        exerciseName: found.name,
        region: found.region,
        videoUrl: found.videoUrl,
        gifUrl: found.gifUrl,
        photoFrames: found.photoFrames,
        block: item.block,
        sets: item.sets,
        reps: item.reps,
        holdSeconds: item.holdSeconds,
        restSeconds: item.restSeconds,
        tempo: item.tempo,
        rpe: item.rpe,
        daysOfWeek: item.daysOfWeek,
        frequency: item.frequency,
        instructions: found.instructions,
        cautions: found.cautions,
        customNote: item.customNote || found.clinicianNote || found.instructions[0] || '',
      } as ProgramExercise);
    }

    if (rows.length > 0) {
      updateDraftProgram({ ...base, exercises: [...base.exercises, ...rows] });
      setProgramNotice(
        skipped > 0
          ? `${rows.length} yeni egzersiz taslağa eklendi (${skipped} hareket zaten programda olduğu için tekrar eklenmedi).`
          : `${rows.length} yeni egzersiz taslağa eklendi. Yayınlamak için "Kaydet ve Danışana Gönder" butonuna basın.`
      );
    } else {
      setProgramNotice('Önerilen tüm hareketler zaten programda mevcut (tekrar eklenmedi).');
    }
    setTab('program');
  };

  const moveProgramRow = (idx: number, dir: -1 | 1) => {
    if (!draftProgram) return;
    const target = idx + dir;
    if (target < 0 || target >= draftProgram.exercises.length) return;
    const copy = [...draftProgram.exercises];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateDraftProgram({ ...draftProgram, exercises: copy });
  };

  const updateProgramRow = (rowId: string, patch: Partial<ProgramExercise>) => {
    if (!draftProgram) return;
    updateDraftProgram({
      ...draftProgram,
      exercises: draftProgram.exercises.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    });
  };

  const removeProgramRow = (rowId: string) => {
    if (!draftProgram) return;
    updateDraftProgram({
      ...draftProgram,
      exercises: draftProgram.exercises.filter((r) => r.id !== rowId),
    });
  };

  const handleAddClinicianFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const entry: FollowUpEntry = {
      id: generateId('fu'),
      patientId: patient.id,
      type: fuType,
      date: new Date().toISOString(),
      submittedBy: 'fizyoterapist',
      vasPainCurrent: fuVas,
      adherencePercent: fuAdherence,
      energyLevel: 4,
      difficultExercises: '',
      patientFeedback: '',
      clinicianEvaluation: fuEval,
      measurements: fuWeight ? { weightKg: Number(fuWeight) } : undefined,
      photos: fuPhotos,
    };
    const next = appendActivity(
      { ...patient, followUps: [...patient.followUps, entry] },
      'fizyoterapist',
      fuType === 'aylik' ? 'Aylık değerlendirme eklendi' : 'Haftalık takip notu eklendi',
      `VAS: ${fuVas}/10 • Uyum: %${fuAdherence}`
    );
    await onUpdatePatient(next);
    setFuEval('');
    setFuWeight('');
    setFuPhotos([]);
  };

  const handleAddOrUpdatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = payPkgId === 'custom';
    const pkg = isCustom ? undefined : packages.find((p) => p.id === payPkgId);
    const pkgName = isCustom ? customPkgName.trim() || 'Kişiye Özel Danışmanlık Paketi' : pkg?.name || 'Özel Danışmanlık';
    const agreed = Number(payAgreed) || 0;
    const paid = Number(payPaid) || 0;
    const status: PaymentRecord['status'] =
      paid >= agreed && agreed > 0 ? 'odendi' : paid > 0 ? 'kismi' : 'bekliyor';

    if (editingPaymentId) {
      const nextPayments = patient.payments.map((p) =>
        p.id === editingPaymentId
          ? {
              ...p,
              packageId: pkg?.id,
              packageName: pkgName,
              agreedAmount: agreed,
              paidAmount: paid,
              paymentDate: payDate ? `${payDate}T12:00:00.000Z` : p.paymentDate,
              method: payMethod,
              status,
              note: payNote,
            }
          : p
      );
      const next = appendActivity(
        { ...patient, agreedFee: agreed, payments: nextPayments },
        'fizyoterapist',
        `Ödeme kaydı güncellendi (${paid.toLocaleString('tr-TR')} / ${agreed.toLocaleString('tr-TR')} TL)`
      );
      await onUpdatePatient(next);
      setEditingPaymentId(null);
      setPayNote('');
      setCustomPkgName('');
      return;
    }

    const rec: PaymentRecord = {
      id: generateId('pay'),
      patientId: patient.id,
      packageId: pkg?.id,
      packageName: pkgName,
      agreedAmount: agreed,
      paidAmount: paid,
      currency: pkg?.currency || 'TL',
      paymentDate: payDate ? `${payDate}T12:00:00.000Z` : new Date().toISOString(),
      method: payMethod,
      status,
      note: payNote,
    };
    const next = appendActivity(
      {
        ...patient,
        assignedPackageId: pkg?.id || patient.assignedPackageId,
        agreedFee: agreed,
        payments: [rec, ...patient.payments],
      },
      'fizyoterapist',
      `Ödeme kaydı eklendi: ${pkgName} (${paid.toLocaleString('tr-TR')} / ${agreed.toLocaleString('tr-TR')} TL)`
    );
    await onUpdatePatient(next);
    setPayNote('');
    setCustomPkgName('');
  };

  const handleEditPayment = (pay: PaymentRecord) => {
    setEditingPaymentId(pay.id);
    if (pay.packageId && packages.some((p) => p.id === pay.packageId)) {
      setPayPkgId(pay.packageId);
      setCustomPkgName('');
    } else {
      setPayPkgId('custom');
      setCustomPkgName(pay.packageName);
    }
    setPayAgreed(String(pay.agreedAmount));
    setPayPaid(String(pay.paidAmount));
    setPayMethod(pay.method);
    setPayDate((pay.paymentDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10));
    setPayNote(pay.note || '');
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm('Bu ödeme kaydını silmek istediğinize emin misiniz?')) return;
    const next = appendActivity(
      { ...patient, payments: patient.payments.filter((p) => p.id !== paymentId) },
      'fizyoterapist',
      'Bir ödeme kaydı silindi'
    );
    await onUpdatePatient(next);
    if (editingPaymentId === paymentId) setEditingPaymentId(null);
  };

  const handleMarkPaymentFull = async (pay: PaymentRecord) => {
    const nextPayments = patient.payments.map((p) =>
      p.id === pay.id ? { ...p, paidAmount: p.agreedAmount, status: 'odendi' as const } : p
    );
    const next = appendActivity(
      { ...patient, payments: nextPayments },
      'fizyoterapist',
      `${pay.packageName} ödemesi eksiksiz tamamlandı işaretlendi`
    );
    await onUpdatePatient(next);
  };

  const persistAnalysis = async (res: ClinicalAnalysisResult) => {
    const entry = {
      id: generateId('ai'),
      createdAt: new Date().toISOString(),
      result: res,
    };
    const nextList = [entry, ...(patient.aiAnalyses || [])].slice(0, 15);
    setSelectedAnalysisId(entry.id);
    setAiResult(res);
    const next = appendActivity(
      { ...patient, aiAnalyses: nextList },
      'fizyoterapist',
      res.source === 'gemini'
        ? `Google Gemini AI klinik analizi kaydedildi (${res.modelUsed || 'Gemini'})`
        : 'Temel klinik değerlendirme özeti oluşturuldu'
    );
    await onUpdatePatient(next);
  };

  const handleRunAi = async () => {
    setAiLoading(true);
    setAiProgressText('Google Gemini bağlantısı hazırlanıyor...');
    try {
      const res = await runGeminiAnalysis(patient, exercises, settings.geminiApiKey, (msg) => {
        setAiProgressText(msg);
      });
      if (res.patientFacingReport) {
        setReportDraft(fixLegacyMojibake(res.patientFacingReport));
      }
      await persistAnalysis(res);
    } finally {
      setAiLoading(false);
      setAiProgressText('');
    }
  };

  const handleDeleteSavedAnalysis = async (analysisId: string) => {
    if (!confirm('Bu kayıtlı AI analizini geçmişten silmek istiyor musunuz?')) return;
    const remaining = (patient.aiAnalyses || []).filter((a) => a.id !== analysisId);
    const nextActive = remaining[0] || null;
    setSelectedAnalysisId(nextActive?.id || null);
    setAiResult((nextActive?.result as ClinicalAnalysisResult) || null);
    await onUpdatePatient({ ...patient, aiAnalyses: remaining });
  };

  const handleSaveClinicianReport = async () => {
    const notif: PatientNotification = {
      id: generateId('ntf'),
      createdAt: new Date().toISOString(),
      type: 'report_update',
      title: `${settings.clinicianName || 'Fzt. Hilal Kaleli'} değerlendirme raporunuzu güncelledi`,
      summary: 'Kişiye özel klinik değerlendirme ve önerileriniz portalınızda yenilendi.',
      changes: ['Kişisel fizyoterapi değerlendirme metni güncellendi.'],
      read: false,
    };
    const next = appendActivity(
      {
        ...patient,
        clinicianReport: reportDraft,
        patientNotifications: [notif, ...(patient.patientNotifications || [])].slice(0, 30),
      },
      'fizyoterapist',
      'Danışana özel klinik değerlendirme raporu kaydedildi'
    );
    await onUpdatePatient(next);
    setReportSavedToast('Değerlendirme raporu kaydedildi ve danışana bildirim gönderildi ✓');
    setTimeout(() => setReportSavedToast(''), 4000);
  };

  const handleUploadMedicalImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length || !patient.anamnesis) return;
    const selectedList = Array.from(files);
    const dicomFiles = selectedList.filter((f) => {
      const l = f.name.toLowerCase();
      return l.endsWith('.dcm') || l.endsWith('.dicom');
    });
    const normalFiles = selectedList.filter((f) => !dicomFiles.includes(f));
    const added: UploadedImage[] = [];

    if (dicomFiles.length > 0) {
      const res = await buildDicomSeriesSheets(dicomFiles);
      for (const sheet of res.sheets) {
        added.push({
          id: generateId('dcm'),
          name: sheet.name,
          type: 'dicom',
          mimeType: sheet.dataUrl ? 'image/jpeg' : 'application/dicom',
          dataUrl: sheet.dataUrl,
          uploadedAt: new Date().toISOString(),
          note: sheet.note,
        });
      }
    }

    for (const f of normalFiles) {
      const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        if (f.size > 2.6 * 1024 * 1024) {
          alert(`"${f.name}" dosyası 2.5 MB sınırını aşıyor.`);
          continue;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('PDF okunamadı'));
          reader.readAsDataURL(f);
        });
        added.push({
          id: generateId('pdf'),
          name: f.name,
          type: 'rapor_pdf',
          mimeType: 'application/pdf',
          dataUrl,
          uploadedAt: new Date().toISOString(),
          note: `PDF Rapor (${Math.max(1, Math.round(f.size / 1024))} KB)`,
        });
      } else {
        const dataUrl = await compressImageFile(f);
        added.push({
          id: generateId('img'),
          name: f.name,
          type: 'mr',
          mimeType: 'image/jpeg',
          dataUrl,
          uploadedAt: new Date().toISOString(),
        });
      }
    }

    if (added.length > 0) {
      const next = appendActivity(
        {
          ...patient,
          anamnesis: {
            ...patient.anamnesis,
            imaging: {
              ...patient.anamnesis.imaging,
              images: [...patient.anamnesis.imaging.images, ...added],
            },
          },
        },
        'fizyoterapist',
        `${added.length} adet MR/Röntgen/PDF/DICOM dosyası eklendi`
      );
      await onUpdatePatient(next);
    }
    e.target.value = '';
  };

  const handleDeleteMedicalImage = async (imgId: string) => {
    if (!patient.anamnesis) return;
    const nextImages = patient.anamnesis.imaging.images.filter((i) => i.id !== imgId);
    const next = appendActivity(
      {
        ...patient,
        anamnesis: {
          ...patient.anamnesis,
          imaging: {
            ...patient.anamnesis.imaging,
            images: nextImages,
          },
        },
      },
      'fizyoterapist',
      'Bir MR/Röntgen/PDF dosyası veritabanından silindi (analiz ve rapor korundu)'
    );
    await onUpdatePatient(next);
  };

  const handleClearAllMedicalImages = async () => {
    if (!patient.anamnesis || patient.anamnesis.imaging.images.length === 0) return;
    const reqPass = (settings.mediaDeletePassword || '').trim();
    if (reqPass) {
      const entered = window.prompt(
        `${patient.anamnesis.imaging.images.length} adet MR/Röntgen/PDF/DICOM dosyasını silmek için Ayarlar'da tanımladığınız Dosya Temizleme Şifresini girin:`
      );
      if (entered === null) return;
      if (entered.trim() !== reqPass) {
        window.alert('Güvenlik şifresi hatalı! Dosyalar silinmedi.');
        return;
      }
    } else if (
      !window.confirm(
        `Yüklenen ${patient.anamnesis.imaging.images.length} adet MR/Röntgen/PDF/DICOM dosyası veritabanından silinecek (yazılı klinik analiz ve danışan raporunuz korunacaktır). Onaylıyor musunuz?`
      )
    ) {
      return;
    }
    const next = appendActivity(
      {
        ...patient,
        anamnesis: {
          ...patient.anamnesis,
          imaging: {
            ...patient.anamnesis.imaging,
            images: [],
          },
        },
      },
      'fizyoterapist',
      'Tüm MR/Röntgen/PDF/DICOM dosyaları yer açmak için temizlendi'
    );
    await onUpdatePatient(next);
  };

  const portalLink = getShareLink('portal', patient.token);
  const anamnezLink = getShareLink('anamnez', patient.token);
  const takipLink = getShareLink('takip', patient.token);
  const programLink = getShareLink('program', patient.token);

  const chartData = patient.followUps.map((f, i) => ({
    name: `${i + 1}. ${f.type === 'aylik' ? 'Ay' : 'Hft'}`,
    Agri: f.vasPainCurrent,
    Uyum: f.adherencePercent,
  }));

  const pickerMatches = exercises
    .filter((ex) => {
      const hasMedia = Boolean(ex.videoUrl || (ex.photoFrames && ex.photoFrames.length > 0) || ex.gifUrl);
      if (!hasMedia) return false;
      if (pickerDomain !== 'all' && ex.domain !== pickerDomain) return false;
      if (pickerConds.length && !pickerConds.every((c) => ((ex.safeFor || []) as string[]).includes(c))) return false;
      const q = exSearch.trim().toLowerCase();
      if (!q) return pickerDomain === 'all' && !pickerConds.length ? ex.domain !== 'fitness' : true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.englishName || '').toLowerCase().includes(q) ||
        ex.region.toLowerCase().includes(q) ||
        (ex.muscle || '').toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    })
    .slice(0, 18);

  const daysUntouched = daysSince(patient.lastClinicianTouchAt);
  const totalAgreed = patient.payments.reduce((s, p) => s + p.agreedAmount, 0);
  const totalPaid = patient.payments.reduce((s, p) => s + p.paidAmount, 0);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3B665B] hover:text-[#25423B] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Tüm Danışanlara Dön
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onOpenReport(patient.anamnesis ? 'anamnez_dolu' : 'anamnez_bos', patient)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#DDD6CC] hover:border-[#3B665B] text-xs font-semibold text-[#1E2422] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#3B665B]" /> Anamnez PDF
          </button>
          {activeProgram && (
            <button
              onClick={() => onOpenReport('egzersiz_programi', patient, activeProgram)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Egzersiz Reçetesi PDF
            </button>
          )}
          <button
            onClick={() => onOpenReport('aylik_rapor', patient)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#DDD6CC] hover:border-[#3B665B] text-xs font-semibold text-[#1E2422] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#3B665B]" /> Gelişim Raporu PDF
          </button>
        </div>
      </div>

      {/* Patient Hero Header */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-editorial text-3xl font-bold text-[#1E2422]">{patient.fullName}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EBF2EF] text-[#25423B] uppercase">
              {patient.status}
            </span>
            {daysUntouched >= 7 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FCECE9] text-[#9E3223]">
                {daysUntouched} gündür temas yok
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#5C6763]">
            <span>Tel: <strong className="text-[#1E2422]">{patient.phone || '—'}</strong></span>
            <span>Danışan Son Giriş/Form: <strong className="text-[#3B665B]">{formatRelativeTr(patient.lastPatientActivityAt)}</strong></span>
            <span>Son İlgilenme (Siz): <strong className="text-[#1E2422]">{formatRelativeTr(patient.lastClinicianTouchAt)}</strong></span>
          </div>
        </div>

        <button
          onClick={handleTouchToday}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#EBF2EF] hover:bg-[#3B665B] text-[#25423B] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
        >
          <CheckCircle2 className="w-4 h-4" /> Bugün İlgilendim Olarak İşaretle
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'ozet', label: 'Özet & Linkler', icon: MessageCircle, badge: 0 },
          { id: 'anamnez', label: 'Anamnez & MR', icon: ClipboardList, badge: 0 },
          { id: 'program', label: `Egzersiz Programı (${activeProgram?.exercises.length || 0})`, icon: Dumbbell, badge: 0 },
          { id: 'gunluk', label: `Günlük Yaşam (${(patient.draftDailyLifePlan || patient.dailyLifePlan)?.items.length || 0})`, icon: HeartHandshake, badge: 0 },
          { id: 'takip', label: `Takip & Grafik (${patient.followUps.length})`, icon: Activity, badge: 0 },
          { id: 'mesaj', label: 'Danışanıma Danış', icon: Send, badge: unreadPatientMsgCount },
          { id: 'ai', label: 'AI Klinik Asistan', icon: Brain, badge: 0 },
          { id: 'odeme', label: 'Paket & Ödeme', icon: Wallet, badge: 0 },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as TabId)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap border transition-all cursor-pointer ${
                active
                  ? 'bg-[#3B665B] text-white border-[#3B665B] shadow-sm'
                  : 'bg-white text-[#4A5551] border-[#E5E0D8] hover:border-[#3B665B]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
              {t.badge > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#D14334] text-white text-[10px] font-extrabold leading-none">
                  {t.badge > 9 ? '9+' : t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: ÖZET & LİNKLER ================= */}
      {tab === 'ozet' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            {/* Patient Dedicated Login Credentials Card */}
            <div className="bg-[#F3F7F5] rounded-3xl border border-[#DDE7E2] p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-xl font-bold text-[#25423B]">
                    Danışan Özel Giriş Bilgileri (Kullanıcı Adı &amp; Şifre)
                  </h2>
                  <p className="text-xs text-[#4A5551]">
                    Danışan ana siteye ({window.location.origin}) bu bilgilerle girdiğinde <strong>sadece kendi ekranını</strong> görür, sizin panelinizi asla göremez.
                  </p>
                </div>
                <a
                  href={buildWhatsAppUrl(
                    patient.phone,
                    `Merhaba ${patient.fullName}, ben Fzt. Hilal Kaleli. Size özel online fizyoterapi portal hesabınız oluşturuldu.\n\n🌐 Giriş Adresi: ${window.location.origin}/giris\n👤 Kullanıcı Adı: ${credUser.trim() || patient.username || 'danisan'}\n🔑 Şifre: ${credPass.trim() || patient.password || '123456'}\n\nBu bilgilerle "Danışan Girişi" sekmesinden girerek anamnez & MR formunuzu doldurabilir, egzersiz seanslarınızı başlatıp takip edebilirsiniz.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-bold shrink-0"
                >
                  <MessageCircle className="w-4 h-4" /> Giriş Bilgilerini WhatsApp’tan Gönder
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#25423B] mb-1">Kullanıcı Adı</label>
                  <input
                    value={credUser}
                    onChange={(e) => setCredUser(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD8D3] bg-white text-sm font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#25423B] mb-1">Şifre</label>
                  <input
                    value={credPass}
                    onChange={(e) => setCredPass(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD8D3] bg-white text-sm font-mono font-semibold"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#2E7D5B]">{credSavedMsg}</span>
                <button
                  type="button"
                  onClick={handleSaveCredentials}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Giriş Bilgilerini Buluta Kaydet
                </button>
              </div>
              {/* Quick 2-Way Messages with Patient */}
              <div className="pt-4 border-t border-[#F0ECE4] space-y-3">
                <div className="text-xs font-bold uppercase text-[#25423B]">
                  Danışan Mesajları ({(patient.messages || []).length})
                </div>
                {(patient.messages || []).length === 0 ? (
                  <p className="text-xs text-[#6C7773]">
                    Danışan portalından gelen sorular burada görünür; buradan doğrudan yanıtlayabilirsiniz.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {(patient.messages || []).map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-2xl text-xs max-w-[85%] ${
                          m.sender === 'fizyoterapist'
                            ? 'ml-auto bg-[#EBF2EF] text-[#1C352E]'
                            : 'mr-auto bg-[#FDF8F4] border border-[#EEDACA] text-[#1E2422]'
                        }`}
                      >
                        <div className="font-bold text-[10px] opacity-75 mb-0.5">
                          {m.sender === 'fizyoterapist' ? 'Fzt. Hilal Kaleli' : patient.fullName} • {formatDateTr(m.timestamp)}
                        </div>
                        <div className="whitespace-pre-line">{m.text}</div>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={handleSendClinicianReply} className="flex gap-2">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Danışana portal üzerinden yanıt yazın..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim()}
                    className="px-4 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Yanıtla
                  </button>
                </form>
              </div>
            </div>
            <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
              <h2 className="font-editorial text-xl font-bold text-[#1E2422]">
                Danışana Özel Online Bağlantılar &amp; WhatsApp Gönderimi
              </h2>
              <p className="text-xs text-[#5C6763]">
                Her bağlantı sadece <strong>{patient.fullName}</strong> dosyasına bağlıdır. Danışan doldurduğunda veriler doğrudan bu profile düşer.
              </p>

              {[
                {
                  key: 'portal',
                  title: '★ TEK LİNK — Danışan Hepsi-Bir-Arada Portalı (Önerilen)',
                  url: portalLink,
                  waMsg: `Merhaba ${patient.fullName}, ben Fzt. Hilal Kaleli. Size özel fizyoterapi portalınızı hazırladım. Bu tek link üzerinden anamnez & MR formunuzu doldurabilir, egzersiz programınızı görebilir ve haftalık kontrollerinizi gönderebilirsiniz:\n${portalLink}`,
                },
                {
                  key: 'anamnez',
                  title: '1. Doğrudan Anamnez & MR Formu Linki',
                  url: anamnezLink,
                  waMsg: `Merhaba ${patient.fullName}, ben Fzt. Hilal Kaleli. Size özel fizyoterapi değerlendirmesi ve egzersiz programınızı hazırlayabilmem için lütfen aşağıdaki anamnez formunu doldurup varsa güncel MR/röntgen görüntülerinizi yükleyiniz:\n${anamnezLink}`,
                },
                {
                  key: 'takip',
                  title: '2. Haftalık / Aylık Kontrol Formu Linki',
                  url: takipLink,
                  waMsg: `Merhaba ${patient.fullName}, haftalık fizyoterapi kontrolünüz için güncel ağrı durumunuzu ve geri bildiriminizi aşağıdaki linkten paylaşabilirsiniz:\n${takipLink}`,
                },
                {
                  key: 'program',
                  title: '3. Animasyonlu Egzersiz Programı Linki',
                  url: programLink,
                  waMsg: `Merhaba ${patient.fullName}, size özel hazırladığım animasyonlu egzersiz programınıza aşağıdaki bağlantıdan her zaman ulaşabilirsiniz:\n${programLink}`,
                },
              ].map((item) => (
                <div key={item.key} className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-4 space-y-2.5">
                  <div className="text-xs font-bold text-[#25423B]">{item.title}</div>
                  <div className="text-[11px] text-[#5C6763] bg-white px-3 py-2 rounded-xl border border-[#EAE5DC] truncate font-mono">
                    {item.url}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildWhatsAppUrl(patient.phone, item.waMsg)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp’tan Gönder
                    </a>
                    <button
                      type="button"
                      onClick={() => copyText(item.key, item.url)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#DDD6CC] text-xs font-semibold text-[#1E2422] cursor-pointer"
                    >
                      {copiedKey === item.key ? <Check className="w-3.5 h-3.5 text-[#3B665B]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === item.key ? 'Kopyalandı' : 'Linki Kopyala'}
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EBF2EF] text-[#25423B] text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Aç / Doldur
                    </a>
                  </div>
                </div>
              ))}
            </div>

            {/* Clinician Quick Note */}
            <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm">
              <h2 className="font-editorial text-xl font-bold text-[#1E2422]">Fizyoterapist Klinik Özeti / Hızlı Not</h2>
              <textarea
                rows={3}
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Bu danışanla ilgili önemli klinik notlarınız, bir sonraki hafta hedefi..."
                className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              />
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={async () => {
                    if (confirm(`${patient.fullName} dosyasını kalıcı olarak silmek istiyor musunuz?`)) {
                      await onDeletePatient(patient.id);
                    }
                  }}
                  className="text-xs text-[#9E3223] hover:underline cursor-pointer"
                >
                  Danışan Dosyasını Sil
                </button>
                <button
                  type="button"
                  onClick={handleTouchToday}
                  className="px-5 py-2.5 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer"
                >
                  Notu Kaydet
                </button>
              </div>
            </div>
          </div>

          {/* Activity Timeline */}
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm h-fit">
            <div className="flex items-center gap-2 text-[#3B665B]">
              <Clock className="w-5 h-5" />
              <h2 className="font-editorial text-xl font-bold text-[#1E2422]">İlgilenme &amp; Aktivite Geçmişi</h2>
            </div>
            <div className="space-y-3">
              {patient.activities.map((act) => (
                <div key={act.id} className="border-l-2 border-[#3B665B]/40 pl-3.5 py-0.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`font-bold uppercase ${
                        act.actor === 'danisan' ? 'text-[#C97B4B]' : 'text-[#3B665B]'
                      }`}
                    >
                      {act.actor === 'danisan' ? 'Danışan' : 'Fzt. Hilal'}
                    </span>
                    <span className="text-[#6C7773]">{formatRelativeTr(act.timestamp)}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#1E2422]">{act.action}</div>
                  {act.detail && <div className="text-[11px] text-[#5C6763]">{act.detail}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: ANAMNEZ & MR ================= */}
      {tab === 'anamnez' && (
        <div className="space-y-5">
          {!patient.anamnesis ? (
            <div className="bg-white rounded-3xl border border-[#E5E0D8] p-10 text-center space-y-3">
              <h2 className="font-editorial text-2xl font-bold">Henüz Anamnez Doldurulmadı</h2>
              <p className="text-sm text-[#5C6763]">
                Danışana "Özet &amp; Linkler" sekmesinden WhatsApp linkini gönderebilir veya linki açıp görüşmede birlikte doldurabilirsiniz.
              </p>
              <a
                href={anamnezLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#3B665B] text-white text-xs font-bold"
              >
                <ExternalLink className="w-4 h-4" /> Anamnez Formunu Şimdi Aç
              </a>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-5">
                {/* Requested Female-Only Home Services & Package Interest */}
                {(patient.anamnesis.interestedPackageId ||
                  (patient.anamnesis.requestedExtraServices &&
                    patient.anamnesis.requestedExtraServices.length > 0)) && (
                  <div className="bg-[#FDF8F4] border border-[#E6CBB5] rounded-2xl p-4 space-y-2">
                    <div className="text-xs font-bold uppercase text-[#8A4F2B]">
                      Danışanın Seçtiği Paket &amp; Ek Evde Terapi Talepleri
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {patient.anamnesis.interestedPackageId && (
                        <span className="px-3 py-1 rounded-full bg-[#EBF2EF] text-[#25423B] font-bold">
                          Online Paket:{' '}
                          {packages.find((p) => p.id === patient.anamnesis?.interestedPackageId)?.name ||
                            patient.anamnesis.interestedPackageId}
                        </span>
                      )}
                      {(patient.anamnesis.requestedExtraServices || []).map((sid) => {
                        const srv = packages.find((p) => p.id === sid);
                        return (
                          <span
                            key={sid}
                            className="px-3 py-1 rounded-full bg-white border border-[#E6CBB5] text-[#8A4F2B] font-bold"
                          >
                            Evde Hizmet Talebi: {srv ? `${srv.name} (${srv.price.toLocaleString('tr-TR')} ${srv.currency})` : sid}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Doctor Restrictions Alert */}
                {patient.anamnesis.doctorRestrictions && (
                  <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-[#C94A38] shrink-0 mt-0.5" />
                    <div className="text-xs text-[#7D2418]">
                      <strong className="block text-sm mb-0.5">Doktorun Sakıncalı / Yasak Gördüğü Hareketler</strong>
                      {patient.anamnesis.doctorRestrictions}
                    </div>
                  </div>
                )}

                {/* Clinical Overview Card */}
                <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-xl font-bold text-[#3B665B]">Klinik Anamnez Özeti</h2>
                    <span className="text-xs text-[#5C6763]">
                      Gönderim: {formatDateTr(patient.anamnesis.submittedAt)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAF8F5] p-4 rounded-2xl text-xs">
                    <div><span className="text-[#5C6763] block">Boy / Kilo</span><strong>{patient.anamnesis.heightCm} cm / {patient.anamnesis.weightKg} kg</strong></div>
                    <div><span className="text-[#5C6763] block">BKİ</span><strong>{patient.anamnesis.bmi}</strong></div>
                    <div><span className="text-[#5C6763] block">İstirahat VAS</span><strong>{patient.anamnesis.vasPainRest} / 10</strong></div>
                    <div><span className="text-[#5C6763] block">Aktivite VAS</span><strong className="text-[#C94A38]">{patient.anamnesis.vasPainActivity} / 10</strong></div>
                  </div>
                  <div className="space-y-2 text-sm">
                    <p><strong>Ana Şikayet:</strong> {patient.anamnesis.chiefComplaint}</p>
                    <p><strong>Doktor Tanısı:</strong> {patient.anamnesis.doctorDiagnosis || '—'}</p>
                    <p><strong>Ameliyat Durumu:</strong> {patient.anamnesis.surgeryRecommended} {patient.anamnesis.surgeryDetails ? `— ${patient.anamnesis.surgeryDetails}` : ''}</p>
                    <p><strong>Tıbbi Geçmiş / İlaçlar:</strong> {patient.anamnesis.chronicDiseases.join(', ') || 'Kronik yok'} • {patient.anamnesis.medications || 'İlaç yok'}</p>
                    <p><strong>Aile Öyküsü:</strong> {patient.anamnesis.familyHistory || '—'}</p>
                    {patient.anamnesis.additionalNotes && (
                      <div className="bg-[#F3F7F5] p-3.5 rounded-2xl text-xs border border-[#DDE7E2]">
                        <strong className="text-[#3B665B] block mb-0.5">Danışanın Ek Notu:</strong>
                        {patient.anamnesis.additionalNotes}
                      </div>
                    )}
                  </div>
                </div>

                {/* MR / X-Ray & Images */}
                <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-editorial text-xl font-bold text-[#3B665B]">MR / Röntgen, DICOM &amp; PDF Raporlar</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EBF2EF] hover:bg-[#DDE9E4] text-[#25423B] text-xs font-bold cursor-pointer">
                        <ImagePlus className="w-4 h-4" /> MR / PDF / .DCM Ekle
                        <input
                          type="file"
                          accept="image/*,.heic,.heif,image/heic,image/heif,application/pdf,.dcm,.dicom"
                          multiple
                          onChange={handleUploadMedicalImage}
                          className="hidden"
                        />
                      </label>
                      {patient.anamnesis.imaging.images.length > 0 && (
                        <>
                          <button
                            type="button"
                            disabled={mediaArchiveBusy}
                            onClick={async () => {
                              setMediaArchiveBusy(true);
                              setMediaArchiveMsg('');
                              try {
                                const { count, result } = await downloadPatientMediaZip(patient, 'share');
                                if (result === 'shared') {
                                  setMediaArchiveMsg(`✓ ${count} dosya Google Drive / iCloud paylaşım menüsüne gönderildi.`);
                                } else if (result === 'downloaded') {
                                  setMediaArchiveMsg(`✓ ${count} dosya ZIP klasörü olarak indirildi.`);
                                }
                              } finally {
                                setMediaArchiveBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F3F7F5] hover:bg-[#DDE9E4] text-[#25423B] border border-[#CFE0D9] text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            <Download className="w-3.5 h-3.5" /> Drive / ZIP Kaydet
                          </button>
                          {settings.driveWebhookUrl?.trim() && (
                            <button
                              type="button"
                              disabled={mediaArchiveBusy}
                              onClick={async () => {
                                setMediaArchiveBusy(true);
                                setMediaArchiveMsg('Google Drive’a yükleniyor...');
                                try {
                                  const res = await uploadPatientFilesToDrive(settings, patient, (cur, tot, name) => {
                                    setMediaArchiveMsg(`${cur}/${tot} yükleniyor (${name})...`);
                                  });
                                  setMediaArchiveMsg(
                                    res.ok
                                      ? `✓ ${res.uploadedCount} dosya Drive klasörüne kaydedildi.`
                                      : `✕ ${res.error || 'Drive yüklemesi başarısız.'}`
                                  );
                                } finally {
                                  setMediaArchiveBusy(false);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                              <FolderUp className="w-3.5 h-3.5" /> Drive’a Kaydet
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleClearAllMedicalImages}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FDF4F2] hover:bg-[#F9E3DF] text-[#9E3223] border border-[#F2CFC9] text-xs font-bold cursor-pointer"
                            title="Analiz bittikten sonra veritabanında yer açmak için dosyaları temizler; klinik raporunuz silinmez."
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Tüm Dosyaları Temizle
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {mediaArchiveMsg && (
                    <div
                      className={`text-xs font-semibold rounded-xl px-3 py-2 border ${
                        mediaArchiveMsg.startsWith('✓')
                          ? 'bg-[#EBF7F0] text-[#1C5C3A] border-[#A6D8BC]'
                          : mediaArchiveMsg.startsWith('✕')
                            ? 'bg-[#FDF4F2] text-[#9E3223] border-[#F2CFC9]'
                            : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC]'
                      }`}
                    >
                      {mediaArchiveMsg}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-[#F3F7F5] p-4 rounded-2xl border border-[#DDE7E2]">
                      <div className="font-bold text-[#25423B]">MR: {patient.anamnesis.imaging.hasMR ? 'MEVCUT' : 'YOK'}</div>
                      <div>Çekim Zamanı: <strong>{patient.anamnesis.imaging.mrRecency}</strong> ({patient.anamnesis.imaging.mrDate || 'Tarih yok'})</div>
                      <div className="mt-1 text-[#4A5551]">{patient.anamnesis.imaging.mrSummary || 'Özet girilmedi'}</div>
                    </div>
                    <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#E5E0D8]">
                      <div className="font-bold text-[#1E2422]">Röntgen: {patient.anamnesis.imaging.hasXray ? 'MEVCUT' : 'YOK'}</div>
                      <div>Çekim Zamanı: <strong>{patient.anamnesis.imaging.xrayRecency}</strong> ({patient.anamnesis.imaging.xrayDate || 'Tarih yok'})</div>
                      <div className="mt-1 text-[#4A5551]">{patient.anamnesis.imaging.xraySummary || 'Özet girilmedi'}</div>
                    </div>
                  </div>
                  {patient.anamnesis.imaging.images.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {patient.anamnesis.imaging.images.map((img) => {
                        const isPdf = isPdfMedia(img);
                        return (
                          <div
                            key={img.id}
                            className="relative group rounded-xl border border-[#DDD6CC] bg-white overflow-hidden flex flex-col"
                          >
                            <button
                              type="button"
                              onClick={() => handleDeleteMedicalImage(img.id)}
                              title="Bu dosyayı veritabanından sil"
                              className="absolute top-1.5 right-1.5 z-10 w-7 h-7 rounded-full bg-[#9E3223]/90 hover:bg-[#7D2418] text-white flex items-center justify-center shadow-sm cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            {isPdf ? (
                              <button
                                type="button"
                                onClick={() => setPreviewMedia(img)}
                                className="flex flex-col items-center justify-center p-3 h-28 w-full bg-[#FDF8F4] hover:bg-[#FAF0E6] text-center gap-1 cursor-pointer"
                              >
                                <FileText className="w-6 h-6 text-[#8A4F2B]" />
                                <span className="text-[11px] font-bold text-[#4A2E1B] line-clamp-2 break-words">
                                  {img.name}
                                </span>
                                <span className="text-[10px] font-semibold text-[#8A4F2B]">
                                  PDF Önizle
                                </span>
                              </button>
                            ) : img.dataUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewMedia(img)}
                                className="relative block w-full h-28 bg-black cursor-zoom-in"
                              >
                                <img
                                  src={img.dataUrl}
                                  alt={img.name}
                                  className="w-full h-full object-cover"
                                />
                                {img.type === 'dicom' && (
                                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[#FDE68A] text-[9px] font-bold">
                                    DICOM
                                  </span>
                                )}
                              </button>
                            ) : (
                              <div className="flex flex-col items-center justify-center p-2 h-28 bg-[#FAF8F5] text-center">
                                <span className="text-[10px] font-bold text-[#25423B]">DICOM Kesit</span>
                                <span className="text-[10px] text-[#5C6763] line-clamp-3 mt-1">{img.note || img.name}</span>
                              </div>
                            )}
                            {img.dataUrl && (
                              <div className="grid grid-cols-2 border-t border-[#EAE5DC] text-[10px] font-bold">
                                <button
                                  type="button"
                                  onClick={() => setPreviewMedia(img)}
                                  className="py-1.5 text-[#25423B] hover:bg-[#EBF2EF] cursor-pointer border-r border-[#EAE5DC]"
                                >
                                  Önizle
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void downloadOrShareDataUrl(img.dataUrl, img.name, isPdf ? 'application/pdf' : img.mimeType)}
                                  className="py-1.5 text-[#8A4F2B] hover:bg-[#FDF8F4] cursor-pointer"
                                >
                                  İndir
                                </button>
                              </div>
                            )}
                            {img.note && (
                              <div className="px-2 py-1 text-[10px] text-[#5C6763] truncate border-t border-[#F0ECE4]" title={img.note}>
                                {img.note}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Body Map */}
              <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm h-fit">
                <h3 className="font-editorial text-lg font-bold text-[#1E2422]">Ağrı Haritası</h3>
                <BodyMap
                  selected={patient.anamnesis.painAreas}
                  intensities={patient.anamnesis.painIntensity as Record<string, PainLevel> | undefined}
                  gender={patient.anamnesis.gender}
                  readOnly
                />
              </div>
              {/* Editable Patient-Facing Professional Report (Zero AI Traces) */}
              <div className="bg-[#FAF8F5] border-2 border-[#3B665B]/30 rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase text-[#3B665B]">
                      Danışana Gönderilecek Profesyonel Değerlendirme Metni (PDF &amp; Portal)
                    </div>
                    <p className="text-[11px] text-[#5C6763]">
                      Tamamen Fzt. Hilal Kaleli’nin kendi üslubuyla yazılır, hiçbir yapay zeka ibaresi içermez. Dilediğiniz gibi düzenleyip kaydedebilirsiniz.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveClinicianReport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Raporu Kaydet (PDF’e Ekle)
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={reportDraft}
                  onChange={(e) => setReportDraft(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-white text-sm leading-relaxed text-[#1E2422]"
                />
                {reportSavedToast && (
                  <div className="text-xs font-bold text-[#2E7D5B]">✓ {reportSavedToast}</div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: EGZERSİZ PROGRAMI (REÇETE STÜDYOSU) ================= */}
      {tab === 'program' && (
        <div className="space-y-5">
          {(() => {
            const access = getExerciseAccessState(patient);
            return access.hasAccess ? (
              <div className="rounded-2xl bg-[#EBF7F0] border border-[#A6D8BC] px-4 py-2.5 text-xs font-bold text-[#1C5C3A] flex flex-wrap items-center justify-between gap-2">
                <span>
                  ✓ Danışana Açık — {access.packageName || 'Aktif Paket'}
                  {access.remainingDays !== null ? ` (${access.remainingDays} gün kaldı)` : ''}
                </span>
                {access.remainingSessions !== null && (
                  <span>Kalan: {access.remainingSessions} seans</span>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FFF8EB] border border-[#E5C9A8] px-4 py-2.5 text-xs font-bold text-[#8A5A2B] flex flex-wrap items-center justify-between gap-2">
                <span>
                  🔒 Danışana Gizli —{' '}
                  {access.reason === 'expired'
                    ? 'Paket süresi dolduğu için danışan egzersizleri göremiyor.'
                    : 'Ödeme & Paketler sekmesinden paketi başlatana kadar danışan egzersizleri göremez.'}
                </span>
                <button
                  type="button"
                  onClick={() => setTab('odeme')}
                  className="px-3 py-1 rounded-full bg-[#8A5A2B] text-white text-[11px] font-bold cursor-pointer"
                >
                  Paketlere Git
                </button>
              </div>
            );
          })()}
          {duplicateExerciseCount > 0 && (
            <div className="rounded-2xl bg-[#FDF4F2] border border-[#E6A399] px-4 py-3 text-xs text-[#7D2418] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-[#B42318] shrink-0" />
                Bu programda {duplicateExerciseCount} adet tekrarlanan egzersiz tespit edildi.
              </div>
              <button
                type="button"
                onClick={handleCleanupDuplicates}
                className="px-3.5 py-1.5 rounded-xl bg-[#B42318] hover:bg-[#912018] text-white text-xs font-bold cursor-pointer"
              >
                Tekrarlanan Egzersizleri Temizle
              </button>
            </div>
          )}
          {programError && (
            <div className="rounded-2xl bg-[#FDF4F2] border-2 border-[#E6A399] px-4 py-3 text-xs font-bold text-[#9E3223] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{programError}</span>
            </div>
          )}
          {programNotice && (
            <div className="rounded-2xl bg-[#EEF4F8] border border-[#BDD4E4] px-4 py-2.5 text-xs font-semibold text-[#1B4965] flex items-center justify-between gap-2">
              <span>{programNotice}</span>
              <button
                type="button"
                onClick={() => setProgramNotice(null)}
                className="text-[11px] font-bold underline cursor-pointer shrink-0"
              >
                Kapat
              </button>
            </div>
          )}
          {/* Sticky Draft Banner — Taslağa Kaydet = sadece taslak, Kaydet ve Danışana Gönder = kaydet + yayınla + bildirim */}
          {isProgramDirty && draftProgram && (
            <div className="sticky top-3 z-30 rounded-3xl bg-[#FFF8EB] border-2 border-[#D9822B] p-4 shadow-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#7C3E00]">
                    <AlertTriangle className="w-4 h-4 text-[#D9822B]" />
                    {hasLocalUnsavedEdits
                      ? programDiffs.length > 0
                        ? `Kaydedilmemiş Taslak Değişiklikleri (${programDiffs.length})`
                        : 'Kaydedilmemiş Taslak Değişiklikleri'
                      : 'Taslak Kaydedildi — Danışana Gönderilmeye Hazır'}
                  </div>
                  <p className="text-xs text-[#8A5A2B]">
                    {hasLocalUnsavedEdits ? (
                      <>
                        Sadece saklamak için <strong>“Taslağa Kaydet”</strong>, hemen danışana göndermek için <strong>“Kaydet ve Danışana Gönder”</strong> butonuna basın.
                      </>
                    ) : (
                      <>
                        Değişiklikleriniz güvenle taslakta duruyor. <strong>“Kaydet ve Danışana Gönder”</strong> butonuna basana kadar danışanın ekranında eski program görünür.
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={draftSaving || programSaving}
                    onClick={discardDraftProgram}
                    className="px-3.5 py-2 rounded-xl bg-white border border-[#E5C9A8] text-xs font-bold text-[#7C3E00] hover:bg-[#FFF2DF] cursor-pointer disabled:opacity-60"
                  >
                    Taslağı İptal Et
                  </button>
                  <button
                    type="button"
                    disabled={draftSaving || programSaving || !hasLocalUnsavedEdits}
                    onClick={saveDraftProgram}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-[#FFF2DF] border-2 border-[#D9822B] text-[#7C3E00] text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {draftSaving ? 'Kaydediliyor...' : 'Taslağa Kaydet'}
                  </button>
                  <button
                    type="button"
                    disabled={programSaving || draftSaving}
                    onClick={publishDraftProgram}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    {programSaving ? 'Gönderiliyor...' : 'Kaydet ve Danışana Gönder'}
                  </button>
                </div>
              </div>
              {draftSavedNotice && !hasLocalUnsavedEdits && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C5C3A] bg-[#EBF7F0] border border-[#A6D8BC] px-3 py-1.5 rounded-xl">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {draftSavedNotice}
                </div>
              )}
              {programDiffs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#F0D9BC]">
                  {programDiffs.slice(0, 6).map((d, i) => (
                    <span key={i} className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white border border-[#EAD0B3] text-[#5C340C]">
                      {d}
                    </span>
                  ))}
                  {programDiffs.length > 6 && (
                    <span className="text-[11px] font-bold text-[#8A5A2B]">+{programDiffs.length - 6} diğer değişiklik</span>
                  )}
                </div>
              )}
            </div>
          )}

          {lastPublishedChanges && !isProgramDirty && (
            <div className="rounded-3xl bg-[#EBF7F0] border border-[#A6D8BC] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-[#1C5C3A]">
                  <CheckCircle2 className="w-4 h-4" />
                  Program buluta kaydedildi ve danışan portalına özel bildirim gönderildi!
                </div>
                <div className="text-xs text-[#2E6B4B]">
                  {lastPublishedChanges.slice(0, 3).join(' • ')}
                </div>
              </div>
              {patient.phone && (
                <a
                  href={buildWhatsAppUrl(
                    patient.phone,
                    `Merhaba ${patient.fullName}, ${settings.clinicianName || 'Fzt. Hilal Kaleli'} olarak egzersiz programınızda güncellemeler yaptım:\n${lastPublishedChanges
                      .slice(0, 5)
                      .map((c) => `• ${c}`)
                      .join('\n')}\n\nGüncel programınızı portalınızdan hemen inceleyebilirsiniz: ${getShareLink('program', patient.token)}`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1EB958] text-white text-xs font-bold shrink-0"
                >
                  <MessageCircle className="w-4 h-4" /> WhatsApp ile Danışana Bildir
                </a>
              )}
            </div>
          )}

          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
                  Kişiye Özel Egzersiz Reçetesi Stüdyosu
                </h2>
                <p className="text-xs text-[#5C6763]">
                  Hazır klinik protokol yükleyin veya 2.200+ gerçek animasyonlu hareketten seçip set, tempo, RPE ve gün bazında reçete oluşturun.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowTemplates((s) => !s);
                    setShowPicker(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#EBF2EF] hover:bg-[#DCE9E3] text-[#25423B] text-xs font-bold cursor-pointer"
                >
                  <Layers className="w-4 h-4" /> Hazır Klinik Şablonlar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPicker((s) => !s);
                    setShowTemplates(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Katalogdan Egzersiz Seç
                </button>
              </div>
            </div>

            {/* One-Click Clinical Templates Drawer (Built-in + Custom Saved + AI Generator) */}
            {showTemplates && (
              <div className="bg-[#FAF8F5] border border-[#DDE7E2] rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#25423B]">
                    Fzt. Hilal Kaleli Klinik Protokolleri &amp; Özel Şablonlar ({CLINICAL_TEMPLATES.length + customTemplates.length})
                  </div>
                  {patient.anamnesis && (
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={async () => {
                        setAiLoading(true);
                        setAiProgressText('Google Gemini bağlantısı hazırlanıyor...');
                        try {
                          const res = await runGeminiAnalysis(
                            patient,
                            exercises,
                            settings.geminiApiKey || '',
                            (msg) => setAiProgressText(msg)
                          );
                          setAiResult(res);
                          if (res.patientFacingReport) setReportDraft(fixLegacyMojibake(res.patientFacingReport));
                          if (res.source !== 'gemini') {
                            alert(
                              `Canlı Google Gemini AI bağlantısı kurulamadı (${res.fallbackReason || 'sunucu hatası'}). Yüklenen MR/raporlar okunamadığı için otomatik şablon uygulanmadı. Lütfen canlı site (fzt-hilal-kaleli.vercel.app) üzerinden tekrar deneyin.`
                            );
                            return;
                          }
                          if (res.suggestedPrescription?.length) {
                            applyAiPrescription(res.suggestedPrescription);
                          }
                          setShowTemplates(false);
                        } finally {
                          setAiLoading(false);
                          setAiProgressText('');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#2B5046] to-[#3B665B] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {aiLoading
                        ? `${aiProgressText || 'AI Şablon Hazırlıyor...'} (${aiElapsedSec} sn)`
                        : 'Yapay Zeka ile Bu Danışana Özel Şablon Üret'}
                    </button>
                  )}
                </div>

                {/* Save current draft program as reusable custom template */}
                {draftProgram && draftProgram.exercises.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 bg-white border border-[#DDE7E2] rounded-xl p-2.5">
                    <input
                      value={newTplName}
                      onChange={(e) => setNewTplName(e.target.value)}
                      placeholder="Mevcut programı yeni şablon olarak kaydet (Şablon adı...)"
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCurrentAsTemplate}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#25423B] text-white text-xs font-bold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Şablon Olarak Kaydet
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[...customTemplates, ...CLINICAL_TEMPLATES].map((tpl) => {
                    const isCustom = customTemplates.some((c) => c.id === tpl.id);
                    return (
                      <div
                        key={tpl.id}
                        className="bg-white border border-[#E5E0D8] hover:border-[#3B665B] rounded-2xl p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                isCustom
                                  ? 'bg-[#FDF8F4] text-[#8A4F2B] border border-[#E6CBB5]'
                                  : 'bg-[#EBF2EF] text-[#3B665B]'
                              }`}
                            >
                              {tpl.badge} • {tpl.items.length} Hareket
                            </span>
                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomTemplate(tpl.id)}
                                title="Özel şablonu sil"
                                className="text-[#9E3223] hover:bg-[#FDF4F2] p-1 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="font-bold text-sm text-[#1E2422]">{tpl.title}</div>
                          <div className="text-[11px] text-[#5C6763]">{tpl.phase}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => applyClinicalTemplate(tpl)}
                          className="w-full py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
                        >
                          Taslağa Yükle
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeProgram && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <input
                  value={activeProgram.title}
                  onChange={(e) => updateDraftProgram({ ...activeProgram, title: e.target.value })}
                  placeholder="Program Başlığı"
                  className="px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-semibold"
                />
                <input
                  value={activeProgram.phase}
                  onChange={(e) => updateDraftProgram({ ...activeProgram, phase: e.target.value })}
                  placeholder="Faz (Örn. Faz 1 — Mobilite)"
                  className="px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
                <textarea
                  rows={2}
                  value={activeProgram.generalNotes}
                  onChange={(e) => updateDraftProgram({ ...activeProgram, generalNotes: e.target.value })}
                  placeholder="Genel program notları..."
                  className="px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                />
                <textarea
                  rows={2}
                  value={activeProgram.warnings}
                  onChange={(e) => updateDraftProgram({ ...activeProgram, warnings: e.target.value })}
                  placeholder="Önemli uyarılar & kısıtlar..."
                  className="px-3.5 py-2 rounded-xl border border-[#F2CFC9] bg-[#FDF8F7] text-xs"
                />
              </div>
            )}

            {/* Visual Animated Inline Exercise Picker */}
            {showPicker && (
              <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#5C6763] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={exSearch}
                      onChange={(e) => setExSearch(e.target.value)}
                      placeholder="2.200+ gerçek animasyonlu fizyoterapi & fitness hareketi ara..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CBD8D3] bg-white text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { id: 'all', label: 'Klinik' },
                      { id: 'fizyoterapi', label: 'Fizyo' },
                      { id: 'postur', label: 'Postür' },
                      { id: 'hamilelik', label: 'Hamilelik' },
                      { id: 'fitness', label: 'Fitness' },
                    ].map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setPickerDomain(d.id as typeof pickerDomain)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          pickerDomain === d.id
                            ? 'bg-[#3B665B] text-white border-[#3B665B]'
                            : 'bg-white text-[#4A5551] border-[#CBD8D3]'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CLINICAL_CONDITION_META.map((m) => {
                    const on = pickerConds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPickerConds((prev) => (on ? prev.filter((x) => x !== m.id) : [...prev, m.id]))}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full border cursor-pointer ${on ? m.badgeClass : 'bg-white text-[#5C6763] border-[#CBD8D3]'}`}
                      >
                        {on ? '✓ ' : '+ '}
                        {m.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto pr-1">
                  {pickerMatches.map((ex) => {
                    const alreadyAdded = Boolean(
                      draftProgram?.exercises.some((r) => r.exerciseId === ex.id)
                    );
                    return (
                    <div
                      key={ex.id}
                      className="bg-white border border-[#DDE7E2] hover:border-[#3B665B] rounded-2xl p-3 flex flex-col justify-between gap-2.5"
                    >
                      <ExerciseVisual
                        exerciseId={ex.id}
                        videoUrl={ex.videoUrl}
                        gifUrl={ex.gifUrl}
                        thumbUrl={ex.thumbUrl}
                        photoFrames={ex.photoFrames}
                        name={ex.name}
                        className="w-full h-36"
                      />
                      <div>
                        <div className="text-xs font-bold text-[#1E2422] line-clamp-2">{ex.name}</div>
                        <div className="text-[11px] text-[#5C6763] truncate">
                          {ex.region} • {ex.equipment}
                        </div>
                        {ex.pregnancySafe && (
                          <div className="text-[10px] font-semibold text-[#8A4F2B] mt-0.5">✓ Hamilelikte güvenli</div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => addExerciseToProgram(ex)}
                        className={`w-full py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${
                          alreadyAdded
                            ? 'bg-[#EBF2EF] text-[#3B665B] cursor-default'
                            : 'bg-[#3B665B] hover:bg-[#25423B] text-white cursor-pointer'
                        }`}
                      >
                        {alreadyAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Programda
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" /> Programa Ekle
                          </>
                        )}
                      </button>
                    </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Exercise Rows */}
          <div className="space-y-3">
            {(activeProgram?.exercises || []).map((row, idx) => (
              <div
                key={row.id}
                className="bg-white rounded-3xl border border-[#E5E0D8] p-5 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4 items-start"
              >
                <ExerciseVisual
                  exerciseId={row.exerciseId}
                  videoUrl={row.videoUrl}
                  gifUrl={row.gifUrl}
                  photoFrames={row.photoFrames}
                  svgAnimationType={row.svgAnimationType}
                  name={row.exerciseName}
                  className="w-full h-48"
                />
                <div className="md:col-span-3 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-[#3B665B]">#{idx + 1} • {row.region}</span>
                        <select
                          value={row.block || 'ana'}
                          onChange={(e) =>
                            updateProgramRow(row.id, { block: e.target.value as ProgramExercise['block'] })
                          }
                          className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#EBF2EF] text-[#25423B] border border-[#CBD8D3]"
                        >
                          <option value="isinma">Isınma &amp; Mobilite</option>
                          <option value="ana">Ana Kuvvetlendirme</option>
                          <option value="soguma">Soğuma &amp; Esneme</option>
                        </select>
                      </div>
                      <h3 className="font-bold text-base text-[#1E2422]">{row.exerciseName}</h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveProgramRow(idx, -1)}
                        className="p-1.5 text-[#4A5551] hover:bg-[#F3F0EA] rounded-lg cursor-pointer"
                        title="Yukarı Taşı"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveProgramRow(idx, 1)}
                        className="p-1.5 text-[#4A5551] hover:bg-[#F3F0EA] rounded-lg cursor-pointer"
                        title="Aşağı Taşı"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeProgramRow(row.id)}
                        className="p-1.5 text-[#9E3223] hover:bg-[#FDF4F2] rounded-lg cursor-pointer"
                        title="Sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Detailed Clinical Dosage Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Set</label>
                      <input
                        value={row.sets}
                        onChange={(e) => updateProgramRow(row.id, { sets: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Tekrar</label>
                      <input
                        value={row.reps}
                        onChange={(e) => updateProgramRow(row.id, { reps: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Tutma</label>
                      <input
                        value={row.holdSeconds || ''}
                        onChange={(e) => updateProgramRow(row.id, { holdSeconds: e.target.value })}
                        placeholder="3 sn"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Dinlenme</label>
                      <input
                        value={row.restSeconds || ''}
                        onChange={(e) => updateProgramRow(row.id, { restSeconds: e.target.value })}
                        placeholder="45 sn"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Tempo</label>
                      <input
                        value={row.tempo || ''}
                        onChange={(e) => updateProgramRow(row.id, { tempo: e.target.value })}
                        placeholder="2-2-3"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Zorluk (RPE)</label>
                      <input
                        value={row.rpe || ''}
                        onChange={(e) => updateProgramRow(row.id, { rpe: e.target.value })}
                        placeholder="RPE 6/10"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                      />
                    </div>
                  </div>

                  {/* Days of Week Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold text-[#5C6763] mr-1">Günler:</span>
                    {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((day) => {
                      const days = row.daysOfWeek || [];
                      const active = days.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => {
                            const nextDays = active ? days.filter((d) => d !== day) : [...days, day];
                            updateProgramRow(row.id, {
                              daysOfWeek: nextDays,
                              frequency:
                                nextDays.length === 7
                                  ? 'Her gün'
                                  : `Haftada ${nextDays.length} gün`,
                            });
                          }}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-[#3B665B] text-white border-[#3B665B]'
                              : 'bg-[#FAF8F5] text-[#6C7773] border-[#DDD6CC]'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={row.videoUrl || ''}
                      onChange={(e) => updateProgramRow(row.id, { videoUrl: e.target.value })}
                      placeholder="Video Linki (YouTube / Shorts / MP4 — isteğe bağlı)"
                      className="w-full px-3 py-1.5 rounded-xl border border-[#CBD8D3] bg-[#F3F7F5] text-xs"
                    />
                    <input
                      value={row.cautions || ''}
                      onChange={(e) => updateProgramRow(row.id, { cautions: e.target.value })}
                      placeholder="⚠️ Dikkat Edilmesi Gerekenler (danışana kırmızı kutuda görünür)"
                      className="w-full px-3 py-1.5 rounded-xl border border-[#F2CFC9] bg-[#FDF8F7] text-xs text-[#7D2418]"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={row.customNote}
                    onChange={(e) => updateProgramRow(row.id, { customNote: e.target.value })}
                    placeholder="Danışana özel yapılış, nefes ve dikkat notu..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
          {dailyLifeItems.length > 0 && (
            <div className="bg-[#F3F7F5] rounded-2xl border border-[#DDE7E2] p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#25423B]">
                <strong>Günlük Yaşam &amp; Ergonomi Videoları:</strong> Günlük yaşam kataloğundaki herhangi bir videoyu bu egzersiz programına ekleyebilir veya danışana özel <em>Günlük Yaşam</em> sekmesini düzenleyebilirsiniz.
              </div>
              <button
                type="button"
                onClick={() => setTab('gunluk')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <HeartHandshake className="w-4 h-4" /> Günlük Yaşam Sekmesine Geç
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3.5: GÜNLÜK YAŞAM & ERGONOMİ ================= */}
      {tab === 'gunluk' && (
        <PatientDailyLifeTab
          patient={patient}
          dailyLifeItems={dailyLifeItems}
          exercises={exercises}
          settings={settings}
          onUpdatePatient={onUpdatePatient}
        />
      )}

      {/* ================= TAB 4: TAKİP & GRAFİK ================= */}
      {tab === 'takip' && (
        <div className="space-y-6">
          {chartData.length > 0 && (
            <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 shadow-sm">
              <h2 className="font-editorial text-xl font-bold text-[#1E2422] mb-4">
                Ağrı Skoru (VAS) &amp; Programa Uyum (%) Gelişimi
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAE5DC" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="left" domain={[0, 10]} tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line yAxisId="left" type="monotone" dataKey="Agri" name="Ağrı (0-10)" stroke="#C94A38" strokeWidth={3} />
                    <Line yAxisId="right" type="monotone" dataKey="Uyum" name="Uyum (%)" stroke="#3B665B" strokeWidth={3} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* 30-Day Adherence Streak + Clinical Scales + Posture Comparison Studio */}
          <AdherenceStreakCard workoutLogs={patient.workoutLogs} />

          <ClinicalScalesSection
            results={patient.scaleResults}
            onSaveResult={async (res) => {
              const next = appendActivity(
                {
                  ...patient,
                  scaleResults: [res, ...(patient.scaleResults || [])],
                },
                'fizyoterapist',
                `${res.scaleName} ölçeği kaydedildi (%${res.scorePercent})`,
                res.severityLabel
              );
              await onUpdatePatient(next);
            }}
          />

          <PostureCompareStudio
            photos={[
              ...(patient.anamnesis?.imaging.images.filter((i) => i.type === 'postur') || []),
              ...patient.followUps.flatMap((f) => f.photos),
            ]}
            onUploadPhoto={async (file, label) => {
              const dataUrl = await compressImageFile(file);
              const img: UploadedImage = {
                id: generateId('post'),
                name: label,
                type: 'postur',
                dataUrl,
                uploadedAt: new Date().toISOString(),
              };
              const nextFollowUp: FollowUpEntry = {
                id: generateId('fu'),
                patientId: patient.id,
                type: 'haftalik',
                date: new Date().toISOString(),
                submittedBy: 'fizyoterapist',
                vasPainCurrent: patient.anamnesis?.vasPainActivity ?? 3,
                adherencePercent: 100,
                energyLevel: 4,
                difficultExercises: '',
                patientFeedback: '',
                clinicianEvaluation: 'Postür karşılaştırma fotoğrafı eklendi.',
                photos: [img],
              };
              const next = appendActivity(
                { ...patient, followUps: [...patient.followUps, nextFollowUp] },
                'fizyoterapist',
                'Postür ilerleme fotoğrafı yüklendi'
              );
              await onUpdatePatient(next);
            }}
          />

          {/* Son 30 Gün Egzersiz Takibi & Hareket Süre Analizi */}
          {patient.workoutLogs && patient.workoutLogs.length > 0 && (() => {
            const cutoff30 = Date.now() - 30 * 86400000;
            const logs30 = patient.workoutLogs.filter(
              (wl) => new Date(wl.completedAt).getTime() >= cutoff30
            );
            const shownLogs = logs30.length > 0 ? logs30 : patient.workoutLogs.slice(0, 10);
            const totalMins30 = logs30.reduce((s, w) => s + (w.durationMinutes || 0), 0);
            const painValues = logs30
              .map((w) => w.overallPainAfter)
              .filter((v): v is number => typeof v === 'number');
            const avgPain30 =
              painValues.length > 0
                ? (painValues.reduce((a, b) => a + b, 0) / painValues.length).toFixed(1)
                : '—';
            let fastCount = 0;
            let hardOrSkipCount = 0;
            for (const wl of logs30) {
              for (const it of wl.items || []) {
                if (it.status !== 'yaptim') hardOrSkipCount += 1;
                if (it.status === 'yaptim' && typeof it.durationSeconds === 'number' && it.durationSeconds > 0 && it.durationSeconds < 15) {
                  fastCount += 1;
                }
              }
            }
            const fmtDur = (sec?: number) => {
              if (typeof sec !== 'number' || sec <= 0) return '';
              if (sec < 60) return `${sec} sn`;
              const m = Math.floor(sec / 60);
              const s = sec % 60;
              return s > 0 ? `${m} dk ${s} sn` : `${m} dk`;
            };

            return (
              <div className="bg-white rounded-3xl border border-[#DDE7E2] p-5 sm:p-6 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-editorial text-xl font-bold text-[#25423B]">
                      Son 30 Gün Egzersiz Takibi ({logs30.length} Seans)
                    </h3>
                    <p className="text-[11px] text-[#5C6763]">
                      Hangi tarihte hangi hareketi ne kadar süre yaptığı, zorlanma ve seans sonrası ağrı kayıtları (otomatik son 35 gün saklanır).
                    </p>
                  </div>
                </div>

                {/* 30-Day Summary KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="rounded-2xl bg-[#F3F7F5] border border-[#DDE7E2] p-3">
                    <div className="text-lg font-extrabold text-[#25423B]">{logs30.length}</div>
                    <div className="text-[10px] font-semibold text-[#5C6763]">Seans (30 Gün)</div>
                  </div>
                  <div className="rounded-2xl bg-[#F3F7F5] border border-[#DDE7E2] p-3">
                    <div className="text-lg font-extrabold text-[#25423B]">{totalMins30} dk</div>
                    <div className="text-[10px] font-semibold text-[#5C6763]">Toplam Süre</div>
                  </div>
                  <div className="rounded-2xl bg-[#FDF4F2] border border-[#F2CFC9] p-3">
                    <div className="text-lg font-extrabold text-[#9E3223]">{avgPain30}</div>
                    <div className="text-[10px] font-semibold text-[#7A3B31]">Ort. Ağrı (VAS)</div>
                  </div>
                  <div className="rounded-2xl bg-[#FFF8EB] border border-[#EAD0B3] p-3">
                    <div className="text-lg font-extrabold text-[#7C3E00]">
                      {hardOrSkipCount + fastCount}
                    </div>
                    <div className="text-[10px] font-semibold text-[#7C5226]">
                      {fastCount > 0 ? `Uyarı (${fastCount} hızlı)` : 'Zorlanma / Atlanan'}
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  {shownLogs.map((wl) => (
                    <div key={wl.id} className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-[#25423B]">
                            {formatDateTr(wl.completedAt)} • {wl.durationMinutes} dk
                          </strong>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-[10px] font-semibold text-[#5C6763]">
                            {wl.mode === 'guided' ? 'Canlı Rehberli' : 'Liste Modu'}
                          </span>
                        </div>
                        {wl.overallPainAfter !== undefined && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FCECE9] text-[#9E3223] font-bold">
                            Seans Sonrası Ağrı: {wl.overallPainAfter}/10
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {wl.items.map((it, i) => {
                          const dur = fmtDur(it.durationSeconds);
                          const isFast =
                            it.status === 'yaptim' &&
                            typeof it.durationSeconds === 'number' &&
                            it.durationSeconds > 0 &&
                            it.durationSeconds < 15;
                          const isLong =
                            typeof it.durationSeconds === 'number' && it.durationSeconds > 300;
                          return (
                            <span
                              key={i}
                              className={`px-2.5 py-1 rounded-lg font-semibold ${
                                it.status === 'yaptim'
                                  ? 'bg-[#EBF2EF] text-[#25423B]'
                                  : it.status === 'zorlandim'
                                    ? 'bg-[#FEF3C7] text-[#92400E]'
                                    : 'bg-[#FCECE9] text-[#9E3223]'
                              }`}
                            >
                              {it.status === 'yaptim' ? '✓' : it.status === 'zorlandim' ? '⚠' : '✗'}{' '}
                              {it.exerciseName}
                              {dur ? ` · ${dur}` : ''}
                              {it.setsCompleted !== undefined && it.totalSets
                                ? ` · ${it.setsCompleted}/${it.totalSets} set`
                                : ''}
                              {isFast ? ' · ⚡Hızlı' : ''}
                              {isLong ? ' · ⏳Uzun' : ''}
                              {it.note ? ` (${it.note})` : ''}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Add Clinician Evaluation */}
          <form onSubmit={handleAddClinicianFollowUp} className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
            <h3 className="font-editorial text-xl font-bold text-[#3B665B]">Yeni Haftalık / Aylık Değerlendirme Ekle</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={fuType}
                onChange={(e) => setFuType(e.target.value as 'haftalik' | 'aylik')}
                className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              >
                <option value="haftalik">Haftalık Kontrol</option>
                <option value="aylik">Aylık Değerlendirme</option>
              </select>
              <input
                type="number"
                min={0}
                max={10}
                value={fuVas}
                onChange={(e) => setFuVas(Number(e.target.value))}
                placeholder="Ağrı (0-10)"
                className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={fuAdherence}
                onChange={(e) => setFuAdherence(Number(e.target.value))}
                placeholder="Uyum %"
                className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              />
              <input
                type="number"
                step="0.1"
                value={fuWeight}
                onChange={(e) => setFuWeight(e.target.value)}
                placeholder="Kilo (kg - opsiyonel)"
                className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={fuEval}
              onChange={(e) => setFuEval(e.target.value)}
              placeholder="Fizyoterapist değerlendirme ve ilerleme notu..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B665B] cursor-pointer">
                <ImagePlus className="w-4 h-4" /> Postür / Gelişim Fotoğrafı Ekle ({fuPhotos.length})
                <input
                  type="file"
                  accept="image/*,.heic,.heif,image/heic,image/heif"
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    const files = e.target.files;
                    if (!files?.length) return;
                    const added: UploadedImage[] = [];
                    for (const f of Array.from(files)) {
                      added.push({
                        id: generateId('img'),
                        name: f.name,
                        type: 'postur',
                        dataUrl: await compressImageFile(f),
                        uploadedAt: new Date().toISOString(),
                      });
                    }
                    setFuPhotos((p) => [...p, ...added]);
                  }}
                />
              </label>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer">
                Değerlendirmeyi Kaydet
              </button>
            </div>
          </form>

          {/* History */}
          <div className="space-y-3">
            {[...patient.followUps].reverse().map((fu) => (
              <div key={fu.id} className="bg-white rounded-3xl border border-[#E5E0D8] p-5 space-y-2 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#3B665B]">
                    {formatDateTr(fu.date)} • {fu.type === 'aylik' ? 'Aylık Değerlendirme' : 'Haftalık Kontrol'}
                  </span>
                  <div className="flex gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FCECE9] text-[#9E3223] font-bold">
                      VAS: {fu.vasPainCurrent}/10
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EBF2EF] text-[#25423B] font-bold">
                      Uyum: %{fu.adherencePercent}
                    </span>
                  </div>
                </div>
                {fu.patientFeedback && <p className="text-xs text-[#1E2422]"><strong>Danışan:</strong> {fu.patientFeedback}</p>}
                {fu.difficultExercises && <p className="text-xs text-[#8A4F2B]"><strong>Zorlayan:</strong> {fu.difficultExercises}</p>}
                {fu.clinicianEvaluation && <p className="text-xs text-[#3B665B]"><strong>Fzt. Hilal:</strong> {fu.clinicianEvaluation}</p>}
                {fu.photos.length > 0 && (
                  <div className="flex gap-2 pt-1">
                    {fu.photos.map((ph) => (
                      <img
                        key={ph.id}
                        src={ph.dataUrl}
                        alt={ph.name}
                        onClick={() => setPreviewMedia(ph)}
                        className="w-20 h-20 object-cover rounded-xl border border-[#DDD6CC] cursor-zoom-in"
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB 5: AI KLİNİK ASİSTAN ================= */}
      {tab === 'ai' && (
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-[#1E2422] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#3B665B]" /> Klinik Karar Destek &amp; AI Reçete Taslak Motoru
              </h2>
              <p className="text-xs text-[#5C6763] mt-1">
                Google Gemini AI ile güncel anamnez, ağrı haritası, MR/Röntgen/DICOM ve PDF raporları analiz edilir; tüm analizler danışan dosyasına kalıcı olarak kaydedilir.
              </p>
            </div>
            <button
              onClick={handleRunAi}
              disabled={aiLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Brain className="w-4 h-4" />
              {aiLoading
                ? `${aiProgressText || 'AI Analiz Ediyor...'} (${aiElapsedSec} sn)`
                : (patient.aiAnalyses?.length || 0) > 0
                  ? 'Güncel Verilerle Yeniden Analiz Et'
                  : 'Anamnezi Analiz Et & Fazlı Reçete Üret'}
            </button>
          </div>

          {/* Persistent Saved AI Analysis History Selector + Delete */}
          {patient.aiAnalyses && patient.aiAnalyses.length > 0 && (
            <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6763]">
                Kaydedilmiş Analiz Geçmişi ({patient.aiAnalyses.length} Kayıt — Sayfadan Çıksanız da Silinmez)
              </div>
              <div className="flex flex-wrap gap-2">
                {patient.aiAnalyses.map((entry, idx) => {
                  const isSel = entry.id === selectedAnalysisId;
                  const r = entry.result as ClinicalAnalysisResult;
                  return (
                    <div
                      key={entry.id}
                      className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl border text-xs transition-all ${
                        isSel
                          ? 'bg-[#2B5046] text-white border-[#2B5046] font-bold shadow-xs'
                          : 'bg-white text-[#25423B] border-[#DDD6CC] hover:border-[#3B665B]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAnalysisId(entry.id);
                          setAiResult(r);
                          if (r.patientFacingReport) setReportDraft(fixLegacyMojibake(r.patientFacingReport));
                        }}
                        className="inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          #{patient.aiAnalyses!.length - idx} • {formatDateTr(entry.createdAt)}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                            isSel
                              ? 'bg-white/20 text-white'
                              : r.source === 'gemini'
                                ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                                : 'bg-[#FDF4F2] text-[#9E3223]'
                          }`}
                        >
                          {r.source === 'gemini' ? r.modelUsed || 'Gemini AI' : 'Yerel'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedAnalysis(entry.id)}
                        title="Bu analizi sil"
                        className={`p-1 rounded-lg cursor-pointer ${
                          isSel ? 'hover:bg-white/20 text-white/90' : 'hover:bg-[#FDF4F2] text-[#9E3223]'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {aiResult && (
            <div className="space-y-5 pt-2">
              {/* Explicit warning whenever live Gemini Vision API could NOT be reached */}
              {aiResult.source !== 'gemini' && (
                <div className="bg-[#FDF4F2] border-2 border-[#E6A399] rounded-2xl p-4 flex items-start gap-3 text-xs text-[#7D2418]">
                  <AlertTriangle className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-sm text-[#9E3223]">
                      Canlı Google Gemini AI Bağlantısı Kurulamadı — Yüklenen MR/PDF Dosyaları Okunamadı!
                    </div>
                    <div>
                      <strong>Sebep:</strong> {aiResult.fallbackReason || 'Sunucu API yanıtı alınamadı.'}
                    </div>
                    <div className="text-[11px] text-[#7D2418]/90">
                      Aşağıda yalnızca anamnez formundaki yazılı bilgilere dayanan temel özet gösterilmektedir. Gerçek MR/Röntgen/PDF görsel doğrulaması ve kişiye özel yapay zeka reçetesi için lütfen canlı site (<strong>fzt-hilal-kaleli.vercel.app</strong>) üzerinden Fzt. Hilal oturumuyla analiz edin.
                    </div>
                  </div>
                </div>
              )}

              {/* Per-File Authenticity & Medical Verification Cards (Catches Fake PDFs & Unrelated Images) */}
              {aiResult.fileVerifications && aiResult.fileVerifications.length > 0 && (
                <div className="bg-white border-2 border-[#BDD4E4] rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#1B4965] uppercase tracking-wider">
                      Yüklenen Dosya Doğrulama &amp; İçerik Denetimi ({aiResult.fileVerifications.length} Dosya)
                    </div>
                    <span className="text-[10px] font-semibold text-[#3C6E8F]">
                      Sahte/ilgisiz PDF ve görüntüler otomatik ayıklanır
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {aiResult.fileVerifications.map((fv, idx) => {
                      const isInvalid = fv.verdict === 'gecersiz_sahte_belge';
                      const isUnreadable = fv.verdict === 'okunamiyor';
                      return (
                        <div
                          key={`${fv.fileName}-${idx}`}
                          className={`rounded-xl p-3 border text-xs space-y-1 ${
                            isInvalid
                              ? 'bg-[#FDF4F2] border-[#E6A399] text-[#7D2418]'
                              : isUnreadable
                                ? 'bg-[#FFF8EB] border-[#E6CBB5] text-[#6E4429]'
                                : 'bg-[#F0F9F4] border-[#A6D8BC] text-[#17422A]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold">{fv.fileName}</span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isInvalid
                                  ? 'bg-[#B42318] text-white'
                                  : isUnreadable
                                    ? 'bg-[#D97706] text-white'
                                    : 'bg-[#16A34A] text-white'
                              }`}
                            >
                              {fv.verdict === 'gecerli_tibbi_goruntu'
                                ? '✓ GEÇERLİ TIBBİ GÖRÜNTÜ'
                                : fv.verdict === 'gecerli_tibbi_rapor'
                                  ? '✓ GEÇERLİ TIBBİ RAPOR'
                                  : isInvalid
                                    ? '✕ GEÇERSİZ / TIBBİ BELGE DEĞİL'
                                    : '⚠ OKUNAMIYOR / BULANIK'}
                            </span>
                          </div>
                          <div>
                            <strong>Tespit Edilen İçerik:</strong> {fixLegacyMojibake(fv.detectedContent)}
                          </div>
                          {fv.clinicalNote && (
                            <div className="opacity-90">
                              <strong>Klinik Not:</strong> {fixLegacyMojibake(fv.clinicalNote)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* AI Clinical Score (0-100) Visual Dashboard */}
              <div className="bg-gradient-to-r from-[#2B5046] to-[#1C352E] text-white rounded-3xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full border-4 border-[#E7D3B0] flex flex-col items-center justify-center shrink-0 bg-white/10">
                    <span className="font-editorial text-3xl font-bold leading-none">
                      {aiResult.clinicalScore.overallScore}
                    </span>
                    <span className="text-[10px] text-[#E7D3B0]">/ 100</span>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#E7D3B0] font-bold">
                      Klinik Sağlık &amp; İyileşme Skoru
                    </div>
                    <div className="text-lg font-bold mt-0.5">{fixLegacyMojibake(aiResult.clinicalScore.riskLevel)}</div>
                  </div>
                </div>
                <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {[
                    { label: 'Ağrı Kontrolü', val: aiResult.clinicalScore.painControlScore },
                    { label: 'Program Uyumu', val: aiResult.clinicalScore.adherenceScore },
                    { label: 'Klinik Güvenlik', val: aiResult.clinicalScore.safetyScore },
                    { label: 'MR / Tanı Netliği', val: aiResult.clinicalScore.diagnosticClarityScore },
                  ].map((m) => (
                    <div key={m.label} className="bg-white/10 rounded-2xl p-3 space-y-1.5">
                      <div className="text-[10px] text-[#E4EEEB]">{m.label}</div>
                      <div className="text-lg font-bold text-white">{m.val}%</div>
                      <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                        <div className="h-full bg-[#E7D3B0] rounded-full" style={{ width: `${m.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-4 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-[#3B665B]">
                    Klinik Sentez ({aiResult.source === 'gemini' ? 'Gemini 3.5 Flash AI' : 'Klinik Kural Motoru'})
                  </div>
                  <p className="text-sm text-[#1E2422] leading-relaxed">{fixLegacyMojibake(aiResult.summary)}</p>
                </div>
                <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase text-[#5C6763]">
                      Biyomekanik &amp; Yaşam Tarzı Değerlendirmesi
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        aiResult.source === 'gemini'
                          ? 'bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC]'
                          : 'bg-[#FFF8EB] text-[#8A5A2B] border border-[#E5C9A8]'
                      }`}
                    >
                      {aiResult.source === 'gemini'
                        ? `Canlı Google Gemini AI (${aiResult.modelUsed || 'gemini-3.5-flash-lite'})${
                            aiResult.visionImagesAnalyzed ? ` • ${aiResult.visionImagesAnalyzed} MR/Röntgen Görseli Okundu` : ''
                          }`
                        : 'Yerel Klinik Kural Motoru (Canlı sitede Gemini API aktif)'}
                    </span>
                  </div>
                  <p className="text-sm text-[#384742] leading-relaxed">{fixLegacyMojibake(aiResult.biomechanicalInsight)}</p>
                </div>
              </div>

              {/* Gemini Multimodal Vision MR / Röntgen Findings */}
              {aiResult.imagingVisionFindings && aiResult.imagingVisionFindings.length > 0 ? (
                <div className="bg-[#EEF4F8] border border-[#BDD4E4] rounded-2xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#1B4965]">
                      MR / Röntgen &amp; e-Nabız Görsel Okuma Bulguları (Gemini Vision)
                    </div>
                    <span className="text-[10px] font-semibold text-[#3C6E8F]">
                      Fizyoterapi ön-değerlendirme desteğidir; kesin tıbbi tanı yerine geçmez
                    </span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-[#1E3A4C] space-y-1">
                    {aiResult.imagingVisionFindings.map((f, i) => (
                      <li key={i}>{fixLegacyMojibake(f)}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                aiResult.fileVerifications && aiResult.fileVerifications.length > 0 && (
                  <div className="bg-[#FFF8EB] border border-[#E6CBB5] rounded-2xl p-4 text-xs text-[#6E4429]">
                    <strong>Doğrulanmış tıbbi MR / Röntgen / PDF raporu bulunamadığı için radyolojik yorum üretilmedi.</strong>{' '}
                    Yukarıdaki klinik değerlendirme yalnızca danışanın yazılı anamnez beyanlarına dayanır.
                  </div>
                )
              )}

              {/* Risk & Contraindications */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {aiResult.riskAlerts.length > 0 && (
                  <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-4 space-y-1.5">
                    <div className="text-xs font-bold text-[#9E3223]">Kırmızı Bayraklar &amp; Hekim Uyarıları</div>
                    <ul className="list-disc list-inside text-xs text-[#7D2418] space-y-1">
                      {aiResult.riskAlerts.map((a, i) => <li key={i}>{fixLegacyMojibake(a)}</li>)}
                    </ul>
                  </div>
                )}
                <div className="bg-[#FDF8F4] border border-[#EEDACA] rounded-2xl p-4 space-y-1.5">
                  <div className="text-xs font-bold text-[#8A4F2B]">Kesinlikle Kaçınılması Gereken Hareketler</div>
                  <ul className="list-disc list-inside text-xs text-[#6E4429] space-y-1">
                    {aiResult.contraindicatedMovements.map((c, i) => <li key={i}>{fixLegacyMojibake(c)}</li>)}
                  </ul>
                </div>
              </div>

              {/* Smart Package & Extra Service Recommendations (AI + Gender Aware) */}
              {aiResult.packageRecommendations && aiResult.packageRecommendations.length > 0 && (
                <div className="bg-gradient-to-br from-[#FDF8F4] to-[#FAF4EE] border border-[#E6CBB5] rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase text-[#8A4F2B]">
                      Akıllı Paket &amp; Ek Hizmet Öneri Stratejisi (Danışan Öyküsüne Göre)
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#8A4F2B] border border-[#E6CBB5]">
                      Sadece Fizyoterapist Görür
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {aiResult.packageRecommendations.map((rec, i) => (
                      <div key={i} className="bg-white rounded-xl border border-[#E6CBB5] p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              rec.category === 'evde_terapi'
                                ? 'bg-[#FCECF0] text-[#9D2B4C]'
                                : 'bg-[#EBF2EF] text-[#25423B]'
                            }`}
                          >
                            {rec.category === 'evde_terapi'
                              ? 'Evde Ek Terapi (Kadınlara Özel)'
                              : 'Birincil Online Paket'}
                          </span>
                          <span className="text-[11px] font-bold text-[#8A4F2B]">
                            {rec.suggestedDuration}
                          </span>
                        </div>
                        <div className="font-bold text-sm text-[#1E2422]">{fixLegacyMojibake(rec.packageTitle)}</div>
                        <p className="text-xs text-[#5C6763] leading-relaxed">{fixLegacyMojibake(rec.reason)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4-Week Phased Plan */}
              <div className="bg-white border border-[#DDE7E2] rounded-2xl p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase text-[#3B665B]">4 Haftalık Fazlı Rehabilitasyon Planı</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="bg-[#F3F7F5] p-3 rounded-xl">
                    <strong className="block text-[#25423B] mb-1">Faz 1 (Hafta 1–2)</strong>
                    {fixLegacyMojibake(aiResult.phasedPlan.phase1)}
                  </div>
                  <div className="bg-[#F3F7F5] p-3 rounded-xl">
                    <strong className="block text-[#25423B] mb-1">Faz 2 (Hafta 3–4)</strong>
                    {fixLegacyMojibake(aiResult.phasedPlan.phase2)}
                  </div>
                  <div className="bg-[#FAF8F5] p-3 rounded-xl border border-[#E5E0D8]">
                    <strong className="block text-[#1E2422] mb-1">İlerleme (Progresyon) Kriteri</strong>
                    {fixLegacyMojibake(aiResult.phasedPlan.progressionCriteria)}
                  </div>
                </div>
              </div>

              {/* Auto-Prescription Draft */}
              {aiResult.suggestedPrescription.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase text-[#3B665B]">
                      Önerilen Kişiye Özel Reçete Taslağı ({aiResult.suggestedPrescription.length} Hareket)
                    </div>
                    <button
                      type="button"
                      onClick={() => applyAiPrescription(aiResult.suggestedPrescription)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer shadow-sm"
                    >
                      <Plus className="w-4 h-4" /> Tüm Önerilen Reçeteyi Tek Tıkla Programa Aktar
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {aiResult.suggestedPrescription.map((item, idx) => {
                      const ex = exercises.find((e) => e.id === item.exerciseId);
                      if (!ex) return null;
                      const alreadyAdded = Boolean(
                        draftProgram?.exercises.some((r) => r.exerciseId === ex.id)
                      );
                      return (
                        <div
                          key={`${item.exerciseId}_${idx}`}
                          className="border border-[#E5E0D8] rounded-2xl p-3.5 flex gap-3 bg-[#FAF8F5] items-center"
                        >
                          <ExerciseVisual
                            exerciseId={ex.id}
                            videoUrl={ex.videoUrl}
                            gifUrl={ex.gifUrl}
                            photoFrames={ex.photoFrames}
                            name={ex.name}
                            className="w-24 h-24 shrink-0"
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="text-xs font-bold text-[#1E2422] line-clamp-1">{ex.name}</div>
                            <div className="text-[11px] font-semibold text-[#3B665B]">
                              {item.sets} Set × {item.reps} • {item.tempo} • {item.rpe}
                            </div>
                            {item.selectionReason && (
                              <div className="text-[11px] text-[#8A4F2B] font-medium">
                                Neden seçildi: {fixLegacyMojibake(item.selectionReason)}
                              </div>
                            )}
                            <div className="text-[11px] text-[#5C6763] line-clamp-2">{fixLegacyMojibake(item.customNote)}</div>
                          </div>
                          <button
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => addExerciseToProgram(ex, item)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 ${
                              alreadyAdded
                                ? 'bg-[#EBF2EF] text-[#3B665B] cursor-default'
                                : 'bg-[#3B665B] hover:bg-[#25423B] text-white cursor-pointer'
                            }`}
                          >
                            {alreadyAdded ? '✓ Programda' : '+ Ekle'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* Editable Patient-Facing Professional Report (Zero AI Traces) */}
              <div className="bg-[#FAF8F5] border-2 border-[#3B665B]/30 rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase text-[#3B665B]">
                      Danışana Gönderilecek Profesyonel Değerlendirme Metni (PDF &amp; Portal)
                    </div>
                    <p className="text-[11px] text-[#5C6763]">
                      Tamamen Fzt. Hilal Kaleli’nin kendi üslubuyla yazılır, hiçbir yapay zeka ibaresi içermez. Dilediğiniz gibi düzenleyip kaydedebilirsiniz.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveClinicianReport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Raporu Kaydet (PDF’e Ekle)
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={reportDraft}
                  onChange={(e) => setReportDraft(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-white text-sm leading-relaxed text-[#1E2422]"
                />
                {reportSavedToast && (
                  <div className="text-xs font-bold text-[#2E7D5B]">✓ {reportSavedToast}</div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB: DANIŞANIMA DANIŞ (MESAJLAŞMA) ================= */}
      {tab === 'mesaj' && (
        <ClinicChatPanel
          role="clinician"
          patient={patient}
          clinicianName={settings.clinicianName || 'Fzt. Hilal Kaleli'}
          onSendMessage={handleClinicianSendMessage}
          onMarkRead={handleClinicianMarkRead}
          sending={chatSending}
          heightClass="h-[calc(100dvh-15rem)] md:h-[640px]"
        />
      )}

      {/* ================= TAB 6: PAKET & ÖDEME ================= */}
      {tab === 'odeme' && (
        <div className="space-y-5">
          {/* Kişiye Özel Paket Başlatma, Kalan Gün & Evde Hizmet Seans Takibi */}
          <PatientPackagesSection
            patient={patient}
            packages={packages}
            onUpdatePatient={async (next) => { await onUpdatePatient(next); }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-[#E5E0D8] p-4">
              <div className="text-xs text-[#5C6763]">Anlaşılan Toplam</div>
              <div className="font-editorial text-2xl font-bold">{totalAgreed.toLocaleString('tr-TR')} TL</div>
            </div>
            <div className="bg-[#F3F7F5] rounded-2xl border border-[#DDE7E2] p-4">
              <div className="text-xs text-[#3B665B]">Alınan Ödeme</div>
              <div className="font-editorial text-2xl font-bold text-[#25423B]">{totalPaid.toLocaleString('tr-TR')} TL</div>
            </div>
            <div className="bg-[#FDF8F4] rounded-2xl border border-[#EEDACA] p-4">
              <div className="text-xs text-[#8A4F2B]">Kalan Bakiye</div>
              <div className="font-editorial text-2xl font-bold text-[#8A4F2B]">
                {Math.max(0, totalAgreed - totalPaid).toLocaleString('tr-TR')} TL
              </div>
            </div>
          </div>

          <form onSubmit={handleAddOrUpdatePayment} className="bg-white rounded-3xl border border-[#E5E0D8] p-4 sm:p-6 space-y-4 shadow-sm overflow-hidden min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-bold text-[#3B665B]">
                {editingPaymentId ? 'Ödeme Kaydını Düzenle' : 'Yeni Paket / Ödeme Kaydı Ekle'}
              </h3>
              {editingPaymentId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPaymentId(null);
                    setPayNote('');
                    setCustomPkgName('');
                  }}
                  className="text-xs font-semibold text-[#9E3223] cursor-pointer"
                >
                  Düzenlemeyi İptal Et
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={payPkgId}
                onChange={(e) => {
                  setPayPkgId(e.target.value);
                  const found = packages.find((p) => p.id === e.target.value);
                  if (found) setPayAgreed(String(found.price));
                }}
                className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              >
                <option value="custom">★ Kişiye Özel Paket Tanımla</option>
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.name} ({pkg.price.toLocaleString('tr-TR')} {pkg.currency})
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={payAgreed}
                onChange={(e) => setPayAgreed(e.target.value)}
                placeholder="Söylenen Ücret (TL)"
                className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-semibold"
              />
              <input
                type="number"
                value={payPaid}
                onChange={(e) => setPayPaid(e.target.value)}
                placeholder="Alınan Tutar (TL)"
                className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-semibold"
              />
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentRecord['method'])}
                className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              >
                <option value="Havale / EFT">Havale / EFT</option>
                <option value="IBAN">IBAN</option>
                <option value="Nakit">Nakit</option>
                <option value="Diğer">Diğer</option>
              </select>
            </div>
            {payPkgId === 'custom' && (
              <input
                required
                value={customPkgName}
                onChange={(e) => setCustomPkgName(e.target.value)}
                placeholder="Kişiye Özel Paket Adı (Örn. 6 Haftalık Özel Menisküs + Pilates)"
                className="w-full max-w-full min-w-0 min-h-[42px] px-3.5 py-2.5 rounded-xl border border-[#3B665B] bg-[#F3F7F5] text-sm font-medium"
              />
            )}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-3 min-w-0">
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  title="Ödeme Tarihi"
                  className="w-full max-w-full min-w-0 appearance-none block min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div className="sm:col-span-6 min-w-0">
                <input
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Not (Örn. 1. taksit alındı, kalan ay ortası)"
                  className="w-full max-w-full min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div className="sm:col-span-3 min-w-0">
                <button type="submit" className="w-full min-h-[42px] px-5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer">
                  {editingPaymentId ? 'Değişiklikleri Kaydet' : 'Ödeme Kaydet'}
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-2.5">
            {patient.payments.map((pay) => {
              const rem = Math.max(0, pay.agreedAmount - pay.paidAmount);
              return (
                <div key={pay.id} className="bg-white rounded-2xl border border-[#E5E0D8] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-sm text-[#1E2422]">{pay.packageName}</div>
                    <div className="text-[#5C6763]">
                      {formatDateTr(pay.paymentDate)} • {pay.method} {pay.note ? `• ${pay.note}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-right">
                      <div className="font-bold text-sm text-[#3B665B]">
                        {pay.paidAmount.toLocaleString('tr-TR')} / {pay.agreedAmount.toLocaleString('tr-TR')} {pay.currency}
                      </div>
                      <div className="text-[11px] text-[#8A4F2B] font-semibold">
                        {rem > 0 ? `Kalan: ${rem.toLocaleString('tr-TR')} ${pay.currency}` : 'Tamamı Ödendi'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {rem > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMarkPaymentFull(pay)}
                          className="px-2.5 py-1.5 rounded-xl bg-[#EBF2EF] hover:bg-[#3B665B] text-[#25423B] hover:text-white font-bold cursor-pointer"
                          title="Kalan bakiyeyi ödendi olarak kapat"
                        >
                          ✓ Tamamla
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEditPayment(pay)}
                        className="p-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] text-[#3B665B] cursor-pointer"
                        title="Düzenle"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(pay.id)}
                        className="p-1.5 rounded-xl hover:bg-[#FDF4F2] text-[#9E3223] cursor-pointer"
                        title="Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Universal PDF & Image Preview / Download Modal */}
      <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
    </div>
  );
};
