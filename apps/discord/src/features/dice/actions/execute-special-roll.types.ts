/**
 * Optional ad-hoc parameters provided when executing a special check without an attached character.
 */
export interface AdHocSpecialParams {
  humanity?: number;
  stains?: number;
  willpower?: number;
  difficulty?: number;
  modifier?: number;
  bloodPotency?: number;
  currentHunger?: number;
  wakeOptions?: {
    healAgg?: boolean;
    blushOfLife?: boolean;
    healWillpower?: boolean;
  };
}
