/** Một đoạn ngắn của câu dài, để luyện từng đoạn. */
export interface LinePart {
  readonly text: string;
  /** Vị trí trong câu: 0 là đầu câu, 1 là cuối câu. */
  readonly from: number;
  readonly to: number;
}
