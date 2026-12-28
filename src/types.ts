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

export interface Statistics extends Counts {
  includesPrivate?: true;
  analyzed: number;
  excluded: number;
  failed: number;
  languages: Language[];
}
