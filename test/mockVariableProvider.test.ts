import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ResolveWarningMessage } from '../src/models/httpVariableResolveResult';
import { MockVariableProvider } from '../src/utils/httpVariableProviders/mockVariableProvider';
import { cities, companies, countries, emailDomains, firstNames, lastNames, passwordSymbols, words } from '../src/utils/mockData/mockData';

const provider = MockVariableProvider.Instance;

async function getValue(name: string): Promise<string> {
    const result = await provider.get(name);
    assert.strictEqual(result.error, undefined);
    assert.strictEqual(result.warning, undefined);
    assert.strictEqual(typeof result.value, 'string');
    return result.value as string;
}

async function expectMockWarning(name: string): Promise<void> {
    const result = await provider.get(name);
    assert.strictEqual(result.error, undefined);
    assert.strictEqual(result.warning, ResolveWarningMessage.IncorrectMockVariableFormat);
}

async function withRandom<T>(value: number, action: () => Promise<T>): Promise<T> {
    const originalRandom = Math.random;
    Math.random = () => value;
    try {
        return await action();
    } finally {
        Math.random = originalRandom;
    }
}

describe('MockVariableProvider', () => {
    describe('has', () => {
        it('claims $mock tokens', async () => {
            assert.strictEqual(await provider.has('$mock'), true);
            assert.strictEqual(await provider.has('$mock firstName'), true);
            assert.strictEqual(await provider.has('$mock int 18 90'), true);
        });

        it('does not claim other variables', async () => {
            assert.strictEqual(await provider.has('$mocky'), false);
            assert.strictEqual(await provider.has('$guid'), false);
            assert.strictEqual(await provider.has('mock'), false);
        });
    });

    describe('field values', () => {
        it('returns firstName and lastName from the wordlists', async () => {
            const firstName = await getValue('$mock firstName');
            const lastName = await getValue('$mock lastName');
            assert.match(firstName, /^[A-Za-z]+$/);
            assert.match(lastName, /^[A-Za-z]+$/);
            assert.ok(firstNames.includes(firstName));
            assert.ok(lastNames.includes(lastName));
        });

        it('returns name as first and last name', async () => {
            const value = await getValue('$mock name');
            const parts = value.split(' ');
            assert.strictEqual(parts.length, 2);
            assert.ok(firstNames.includes(parts[0]));
            assert.ok(lastNames.includes(parts[1]));
        });

        it('returns username as lowercase first.last with digits', async () => {
            const value = await getValue('$mock username');
            assert.match(value, /^[a-z]+\.[a-z]+\d+$/);
        });

        it('returns email on a reserved domain', async () => {
            const value = await getValue('$mock email');
            assert.match(value, /^[a-z]+\.[a-z]+\d+@(example\.com|example\.org|mail\.test)$/);
            const [local, domain] = value.split('@');
            assert.match(local, /^[a-z]+\.[a-z]+\d+$/);
            assert.ok(emailDomains.includes(domain));
        });

        it('returns city, country, company, and word from the wordlists', async () => {
            assert.ok(cities.includes(await getValue('$mock city')));
            assert.ok(countries.includes(await getValue('$mock country')));
            assert.ok(companies.includes(await getValue('$mock company')));
            assert.ok(words.includes(await getValue('$mock word')));
        });

        it('returns sentence with 4-6 known words', async () => {
            const value = await getValue('$mock sentence');
            const parts = value.split(' ');
            assert.ok(parts.length >= 4 && parts.length <= 6);
            assert.ok(parts.every(part => words.includes(part)));
        });

        it('returns int within min inclusive and max exclusive', async () => {
            for (let i = 0; i < 100; i++) {
                const value = Number(await getValue('$mock int 18 90'));
                assert.ok(Number.isInteger(value));
                assert.ok(value >= 18 && value < 90);
            }
        });

        it('returns float with two decimals within range', async () => {
            for (let i = 0; i < 100; i++) {
                const raw = await getValue('$mock float 0 5');
                assert.match(raw, /^\d+\.\d{2}$/);
                const value = Number(raw);
                assert.ok(value >= 0 && value <= 5);
            }
        });

        it('returns digits as a zero-padded numeric string', async () => {
            for (let i = 0; i < 20; i++) {
                const value = await getValue('$mock digits 6');
                assert.match(value, /^\d{6}$/);
            }
        });

        it('returns bool as true or false', async () => {
            const value = await getValue('$mock bool');
            assert.ok(value === 'true' || value === 'false');
        });

        it('returns password with default length 12 and at least one digit and symbol', async () => {
            for (let i = 0; i < 50; i++) {
                const value = await getValue('$mock password');
                assert.strictEqual(value.length, 12);
                assert.match(value, /[0-9]/);
                assert.ok([...value].some(char => passwordSymbols.includes(char)));
                assert.ok([...value].every(char => /[A-Za-z0-9]/.test(char) || passwordSymbols.includes(char)));
            }
        });

        it('returns password with requested length', async () => {
            for (let i = 0; i < 20; i++) {
                const value = await getValue('$mock password 16');
                assert.strictEqual(value.length, 16);
                assert.match(value, /[0-9]/);
                assert.ok([...value].some(char => passwordSymbols.includes(char)));
            }
        });
    });

    describe('case-insensitive fields', () => {
        it('resolves fields regardless of case', async () => {
            assert.ok(firstNames.includes(await getValue('$mock FIRSTNAME')));
            assert.ok(lastNames.includes(await getValue('$mock LastName')));
            assert.match(await getValue('$mock EMAIL'), /@/);
            assert.match(await getValue('$mock InT 1 5'), /^\d+$/);
            assert.strictEqual((await getValue('$mock PASSWORD 8')).length, 8);
        });
    });

    describe('warnings for invalid format', () => {
        const invalidTokens = [
            '$mock',
            '$mock unknown',
            '$mock int',
            '$mock int 1',
            '$mock int a b',
            '$mock int 5 5',
            '$mock int 10 5',
            '$mock float',
            '$mock float 0',
            '$mock float a b',
            '$mock float 5 5',
            '$mock digits',
            '$mock digits 0',
            '$mock digits abc',
            '$mock password abc',
            '$mock password 3',
            '$mock password 0',
        ];

        for (const token of invalidTokens) {
            it(`warns for ${token}`, async () => {
                await expectMockWarning(token);
            });
        }
    });

    describe('JSON safety', () => {
        it('never outputs forbidden JSON or variable characters', async () => {
            const tokens = [
                '$mock firstName',
                '$mock lastName',
                '$mock name',
                '$mock username',
                '$mock email',
                '$mock password 32',
                '$mock city',
                '$mock country',
                '$mock company',
                '$mock word',
                '$mock sentence',
                '$mock int -100 100',
                '$mock float -10 10',
                '$mock digits 12',
                '$mock bool',
            ];

            for (let i = 0; i < 25; i++) {
                for (const token of tokens) {
                    const value = await getValue(token);
                    assert.doesNotMatch(value, /["\\{}$]/);
                }
            }
        });
    });

    describe('deterministic edge cases', () => {
        it('pads digits with leading zeros', async () => {
            const value = await withRandom(0, () => getValue('$mock digits 6'));
            assert.strictEqual(value, '000000');
        });

        it('includes the lower int bound at random 0', async () => {
            const value = await withRandom(0, () => getValue('$mock int 18 90'));
            assert.strictEqual(value, '18');
        });

        it('excludes the upper int bound near random 1', async () => {
            const value = await withRandom(0.9999, () => getValue('$mock int 18 90'));
            assert.strictEqual(value, '89');
        });

        it('formats float with two decimals', async () => {
            const value = await withRandom(0.5, () => getValue('$mock float 0 5'));
            assert.strictEqual(value, '2.50');
        });

        it('keeps password digit and symbol guarantees under extreme random values', async () => {
            for (const randomValue of [0, 0.9999]) {
                const value = await withRandom(randomValue, () => getValue('$mock password 8'));
                assert.strictEqual(value.length, 8);
                assert.match(value, /[0-9]/);
                assert.ok([...value].some(char => passwordSymbols.includes(char)));
            }
        });

        it('generates the minimum sentence word count at random 0', async () => {
            const value = await withRandom(0, () => getValue('$mock sentence'));
            assert.strictEqual(value.split(' ').length, 4);
        });

        it('maps bool deterministically', async () => {
            assert.strictEqual(await withRandom(0, () => getValue('$mock bool')), 'true');
            assert.strictEqual(await withRandom(0.9999, () => getValue('$mock bool')), 'false');
        });
    });

    describe('mock data integrity', () => {
        it('has 50 unique entries in each wordlist', () => {
            for (const list of [firstNames, lastNames, cities, countries, companies, words]) {
                assert.strictEqual(list.length, 50);
                assert.strictEqual(new Set(list).size, 50);
                assert.ok(list.every(value => value.length > 0));
            }
        });

        it('uses only reserved email domains', () => {
            assert.deepStrictEqual(emailDomains, ['example.com', 'example.org', 'mail.test']);
        });

        it('contains no forbidden characters in wordlists or symbols', () => {
            const allValues = [...firstNames, ...lastNames, ...cities, ...countries, ...companies, ...words, ...emailDomains, passwordSymbols];
            for (const value of allValues) {
                assert.doesNotMatch(value, /["\\{}$]/);
            }
        });

        it('exposes $mock from getAll', async () => {
            const all = await provider.getAll();
            assert.ok(all.some(variable => variable.name === '$mock'));
        });
    });
});
