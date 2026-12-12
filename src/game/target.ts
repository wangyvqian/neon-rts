/** 任何能被攻击的目标（单位或建筑）都实现这个接口。 */
export interface Damageable {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  team: number;
  /** 'worker' | 'soldier' | 'base'，用来区分单位和建筑 */
  kind: string;
  takeDamage(amount: number): void;
}
