import { tableFromIPC } from 'apache-arrow';

export interface ArrowTableData {
    columns: string[];
    rows: string[][];
    totalRows: number;
    truncated: boolean;
}

export class ArrowUtility {
    private static readonly maxPreviewRows = 1000;

    public static parse(buffer: Buffer): ArrowTableData {
        const table = tableFromIPC(new Uint8Array(buffer));
        const columns = table.schema.fields.map(field => field.name);
        // Field names can repeat, so look up each vector by its schema position.
        const vectors = columns.map((_, index) => table.getChildAt(index)!);
        const totalRows = table.numRows;
        const limit = Math.min(this.maxPreviewRows, totalRows);

        const rows: string[][] = [];
        for (let i = 0; i < limit; i++) {
            rows.push(vectors.map(vector => this.stringifyCell(vector.get(i))));
        }

        return {
            columns,
            rows,
            totalRows,
            truncated: limit < totalRows
        };
    }

    private static stringifyCell(value: unknown): string {
        if (value === null || value === undefined) {
            return '';
        }

        if (typeof value === 'bigint') {
            return value.toString();
        }

        if (value instanceof Date) {
            return value.toISOString();
        }

        if (typeof value === 'object') {
            // Arrow returns Struct/List/Map values as objects or vector-like
            // proxies. Prefer their own toString when it is meaningful,
            // otherwise fall back to JSON with BigInt support.
            try {
                return JSON.stringify(value, (_key, val) =>
                    typeof val === 'bigint' ? val.toString() : val);
            } catch {
                return String(value);
            }
        }

        return String(value);
    }
}
