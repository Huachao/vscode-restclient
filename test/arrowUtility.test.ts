import { tableFromArrays, tableToIPC } from 'apache-arrow';
import { strict as assert } from 'assert';
import { describe, it } from 'node:test';
import { ArrowUtility } from '../src/utils/arrowUtility';

describe('Arrow preview', () => {
    it('limits compact streams while preserving the total row count', () => {
        const table = tableFromArrays({ flag: Array(10000).fill(true) });
        const preview = ArrowUtility.parse(Buffer.from(tableToIPC(table, 'stream')));

        assert.equal(preview.rows.length, 1000);
        assert.equal(preview.totalRows, 10000);
        assert.equal(preview.truncated, true);
    });

    it('preserves distinct values for columns with the same name', () => {
        const table = tableFromArrays({ id: Int32Array.of(5, 6), other: Int32Array.of(42, 17) });
        table.schema.fields[1] = table.schema.fields[1].clone({ name: 'id' });
        const preview = ArrowUtility.parse(Buffer.from(tableToIPC(table, 'stream')));

        assert.deepEqual(preview.columns, ['id', 'id']);
        assert.deepEqual(preview.rows, [['5', '42'], ['6', '17']]);
        assert.equal(preview.truncated, false);
    });
});
