export type Equipamento =
  | 'halteres'
  | 'banco'
  | 'barra'
  | 'polia'
  | 'leg-press'
  | 'extensora'
  | 'flexora'
  | 'maquina-supino'
  | 'voador'
  | 'maquina-ombro'
  | 'voador-inverso'
  | 'abdutora'
  | 'bicicleta'
  | 'eliptico'

export type Grupo =
  'peito' | 'costas' | 'ombros' | 'bracos' | 'pernas' | 'gluteos' | 'core' | 'cardio' | 'mobilidade'

/** O que se registra em cada série do exercício. */
export type Medida = 'carga' | 'corpo' | 'tempo' | 'livre'

export interface Exercicio {
  id: string
  nome: string
  grupo: Grupo
  medida: Medida
  /** Tudo o que a academia precisa ter para fazer o exercício. */
  equipamentos: Equipamento[]
  /** Quanto somar quando for hora de subir a carga, em kg. */
  incremento: number
  /** Dois halteres ou duas polias, em que se anota o peso de um só. */
  doisPesos?: true
  /** Cada série é feita de um lado e depois do outro. */
  umLadoPorVez?: true
  /** Do melhor substituto para o pior. */
  substitutos: string[]
  /** Presente quando o exercício exige mais da lombar. */
  lombar?: { aviso: string; comApoio: string }
  passos: string[]
  erro: string
  dica: string
  /** Código do vídeo no YouTube. */
  video: string
  /** Início e fim do movimento, ou uma pose só. */
  imagens: string[]
  /** Diferença entre a ilustração e o que deve ser feito. */
  notaImagem?: string
}

export type Cor = 'vermelha' | 'azul' | 'amarela' | 'verde' | 'branca' | 'presilha'

export interface ItemTreino {
  id: string
  exercicioId: string
  series: number
  /** Repetições, ou segundos quando a medida é tempo. */
  min: number
  max: number
  /** Segundos de descanso. */
  descanso: number
  porLado?: boolean
  /** Texto livre para itens sem contagem, como "10 a 15 min". */
  alvo?: string
}

export interface Treino {
  id: string
  ordem: number
  nome: string
  /** 1 é segunda e 7 é domingo. Nulo quando vale para todos os dias. */
  diaSemana: number | null
  cor: Cor
  minutos: number
  aquecimento: string
  /** Menor número é reposto primeiro. */
  prioridade: number
  itens: ItemTreino[]
}

export interface Jogo {
  diaSemana: number
  nome: string
}

export interface Academia {
  id: string
  nome: string
  equipamentos: Equipamento[]
  /** Jogos ficam na academia porque a rotina muda junto com o lugar. */
  jogos: Jogo[]
}

/** Escolha manual que vale só em uma academia. */
export interface Troca {
  academiaId: string
  itemId: string
  exercicioId: string
}

export interface Sessao {
  id: string
  treinoId: string
  nome: string
  cor: Cor
  academiaId: string
  academiaNome: string
  /** Data local, no formato AAAA-MM-DD. */
  data: string
  inicio: number
  fim: number | null
  aberta: 0 | 1
  /** Cópia dos itens no momento do treino, para o plano poder mudar depois. */
  itens: ItemTreino[]
  atual: number
  descansoAte: number | null
}

export interface Serie {
  id: string
  sessaoId: string
  itemId: string
  exercicioId: string
  academiaId: string
  ordem: number
  carga: number
  /** Repetições, ou segundos quando a medida é tempo. */
  reps: number
  feitaEm: number
}

export type MedidaCorporal = 'peso' | 'cintura' | 'quadril' | 'peito' | 'braco' | 'coxa'

/** Peso e medidas de um dia. Só guarda o que foi informado. */
export interface RegistroCorporal {
  /** Data local, no formato AAAA-MM-DD. */
  id: string
  valores: Partial<Record<MedidaCorporal, number>>
}

export type Pose = 'frente' | 'lado' | 'costas'

/** Fica só no aparelho: não entra no arquivo nem no backup. */
export interface Foto {
  id: string
  data: string
  pose: Pose
  imagem: ArrayBuffer
}

export interface Orientacao {
  titulo: string
  texto: string
}

/** As trocas vão junto porque apontam para os itens deste plano. */
export interface PlanoGuardado {
  treinos: Treino[]
  trocas: Troca[]
}

export interface Ajustes {
  id: 'ajustes'
  academiaAtual: string
  cuidarLombar: boolean
  orientacoes: Orientacao[]
  ultimaExportacao: number | null
  /** O plano que foi trocado por outro, para a pessoa poder voltar. */
  planoAnterior?: PlanoGuardado
}
