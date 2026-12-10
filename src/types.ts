export type LangCode = 'pt' | 'es' | 'en' | 'ca';

export interface Volunteer {
  id: string | number;
  nome?: string;
  name?: string;
  funcao?: string;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  notas?: string | null;
  ativo?: boolean;
  aprovado?: boolean;
  status_aprovacao?: string;
  data_entrada?: string | null;
  data_saida?: string | null;
  created_at?: string | null;
  updated_at?: string;
}

export interface Task {
  id: string | number;
  titulo: string;
  categoria?: string | null;
  responsavel?: string | null;
  data_limite?: string | null;
  data?: string | null;
  hora_inicio?: string | null;
  hora_fim?: string | null;
  descricao?: string | null;
  status?: string | null;
  concluida?: boolean | null;
  updated_at?: string;
}

export interface Horario {
  id: string | number;
  titulo: string;
  dia_semana?: string | null;
  data?: string | null;
  hora_inicio?: string | null;
  hora_fim?: string | null;
  responsavel?: string | null;
  local?: string | null;
  volunteer_id?: string | number | null;
}

export interface Categoria {
  id: string | number;
  nome: string;
  icone?: string | null;
  cor?: string | null;
  tipo?: string | null;
  descricao?: string | null;
  imagem_fundo?: string | null;
}

export interface Arquivo {
  id?: string | number;
  nome_original: string;
  nome_arquivo: string;
  tipo: string;
  bucket: string;
  caminho: string;
  url_publica: string;
  tamanho_bytes: number;
}

export interface Message {
  id: string | number;
  volunteer_id?: string | number | null;
  message?: string | null;
  content?: string | null;
  is_group?: boolean | null;
  type?: string | null;
  recipient_name?: string | null;
  created_at?: string | null;
}

export interface ConfigRow {
  id?: string | number;
  chave?: string;
  valor?: string;
  descricao?: string;
}

export interface Conteudos {
  bienvenida?: string;
  recomendacoes?: string;
  nota?: string;
  horarios_subtitle?: string;
  programa?: string;
  programa_semanal?: string;
  ai_plannings?: string;
  ai_plan_templates?: string;
  volunteer_reviews?: string;
  [key: string]: string | undefined;
}

export interface ProgramaSemanal {
  headers: { dia: string; data: string }[];
  rows: string[][];
}

export interface LocalizedTaskCopy {
  titulo: string;
  categoria?: string;
  descricao?: string;
}

export type MultilingualTextMap = Partial<Record<LangCode, string>>;
export type MultilingualTaskMap = Partial<Record<LangCode, LocalizedTaskCopy>>;

export interface AiPlanningStep {
  taskId?: string | number | null;
  horario?: string;
  titulo: string;
  categoria?: string;
  iconKey?: string;
  descricao?: string;
  paletteIdx?: number;
  translations?: MultilingualTaskMap;
}

export interface AiPlanningCardData {
  id: string;
  dayLabel?: string;
  dayLabelTranslations?: MultilingualTextMap;
  date?: string;
  volunteer: string;
  createdAt?: string;
  steps: AiPlanningStep[];
}

export interface AiPlanTemplate {
  id: string;
  name: string;
  dayLabel?: string;
  dayLabelTranslations?: MultilingualTextMap;
  createdAt?: string;
  steps: AiPlanningStep[];
}

export type VolunteerHistoryStatus = 'pendente' | 'ativo' | 'concluido' | 'removido';

export interface VolunteerHistoryRecord {
  historyId: string;
  volunteerId?: string | number | null;
  nome: string;
  funcao?: string;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  fotoPerfil?: string | null;
  fotoDocumento?: string | null;
  notas?: string | null;
  dataEntrada?: string | null;
  dataSaida?: string | null;
  status: VolunteerHistoryStatus;
  origem: 'auto_cadastro' | 'admin';
  registeredAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  archivedReason?: string | null;
  tasksCompletedCount?: number;
  tasksTotalCount?: number;
  tasksSnapshot?: string[];
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface VolunteerReview {
  id: string;
  volunteerId: string;
  volunteerName: string;
  volunteerRole?: string;
  rating: number;
  tags: string[];
  comment: string;
  status: ReviewStatus;
  createdAt: string;
  reviewedAt?: string;
}
