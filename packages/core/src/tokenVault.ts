// TODO(claude-code): Implement token vault with consistent alias mapping and deduplication.
import type { Entity } from './types';

export class TokenVault {
  private map = new Map<string, Entity>();

  get(_token: string): Entity | undefined {
    return this.map.get(_token);
  }

  set(token: string, entity: Entity): void {
    this.map.set(token, entity);
  }

  clear(): void {
    this.map.clear();
  }
}
