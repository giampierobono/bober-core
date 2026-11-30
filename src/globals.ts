/** Entry of the card picker (`window.customCards`). */
export interface CustomCardEntry {
  type: string;
  name: string;
  description: string;
  preview?: boolean;
  documentationURL?: string;
}

/** Entry of the strategy picker (`window.customStrategies`). */
export interface CustomStrategyEntry {
  type: string;
  strategyType: 'dashboard' | 'view';
  name?: string;
  description?: string;
  documentationURL?: string;
}

declare global {
  interface Window {
    /** Card picker entries; undefined until the first custom card registers. */
    customCards?: CustomCardEntry[];
    /** Strategy picker entries; undefined until the first custom strategy registers. */
    customStrategies?: CustomStrategyEntry[];
  }
}
