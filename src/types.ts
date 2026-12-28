export interface Repository {
  name: string;
  owner: string;
  branch: string;
  sizeKiB: number;
  private?: true;
}

export interface Counts {
  files: number;
  code: number;
  comments: number;
  blanks: number;
}

export interface Language extends Counts {
  name: string;
}

export interface HistoryPoint {
  date: string;
  code: number;
}

export interface Change {
  date: string;
  lines: number;
  percent: number | null;
}

export interface Growth {
  points: HistoryPoint[];
  weekly: Change | null;
  monthly: Change | null;
}

export interface CommunityTotals {
  repositories: number;
  files: number;
  attributedLines: number;
  nonblankLines: number;
  code: { minimum: number; maximum: number };
}

export interface Statistics extends Counts {
  community?: CommunityTotals;
  growth?: Growth;
  includesPrivate?: true;
  analyzed: number;
  excluded: number;
  failed: number;
  languages: Language[];
}
