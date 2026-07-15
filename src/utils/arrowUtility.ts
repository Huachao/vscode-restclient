import { tableFromIPC } from 'apache-arrow';

export interface ArrowTableData {
    columns: string[];
    rows: string[][];
    totalRows: number;
    truncated: boolean;
}

export class ArrowUtility {
    /**
     * Parse an Apache Arrow IPC stream (or file) buffer into a simple tabular
     * representation that can be rendered as HTML.
     *
     * @param buffer Raw response body bytes.
     * @param maxRows Optional cap on the number of rows returned. When the table
     *                has more rows than this limit only the first `maxRows` are
     *                returned and `truncated` is set to true.
     */
    public static parse(buffer: Buffer, maxRows?: number): ArrowTableData {
        const table = tableFromIPC(new Uint8Array(buffer));

        const columns = table.schema.fields.map(field => field.name);
        const totalRows = table.numRows;
        const limit = maxRows && maxRows > 0 ? Math.min(maxRows, totalRows) : totalRows;

        const rows: string[][] = [];
        for (let i = 0; i < limit; i++) {
            const record = table.get(i);
            const row: string[] = columns.map(column => this.stringifyCell(record?.[column]));
            rows.push(row);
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
