import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import { TIMES, deal } from './scripts/test-times.mjs';

/**
 * Which test files a machine runs (--shard, in the Check workflow): by how long they take. vitest's own way deals each machine the same
 * number of files, and one then ran twice as long as another. why: code/2027-01-02-tests-dealt-by-time
 */
export class ByTime extends BaseSequencer {
  private name = (f: TestSpecification): string => relative(this.ctx.config.root, f.moduleId).replaceAll('\\', '/');
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!, mine = new Set(deal(files.map(this.name), count)[index - 1]);
    return files.filter((f) => mine.has(this.name(f)));
  }
  /** The slow ones first, so that none is left running alone at the end. */
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const cost = (f: TestSpecification): number => TIMES.files[this.name(f)] ?? 0;
    return (await super.sort(files)).sort((a, b) => cost(b) - cost(a));
  }
}
