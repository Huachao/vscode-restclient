import * as Constants from '../../common/constants';
import { ResolveWarningMessage } from '../../models/httpVariableResolveResult';
import { VariableType } from '../../models/variableType';
import { cities, companies, countries, emailDomains, firstNames, lastNames, passwordSymbols, words } from '../mockData/mockData';
import { HttpVariable, HttpVariableProvider } from './httpVariableProvider';

export class MockVariableProvider implements HttpVariableProvider {
    private static _instance: MockVariableProvider;

    public static get Instance(): MockVariableProvider {
        if (!this._instance) {
            this._instance = new MockVariableProvider();
        }

        return this._instance;
    }

    public readonly type: VariableType = VariableType.Mock;

    private constructor() { }

    public async has(name: string): Promise<boolean> {
        const [variableName] = name.trim().split(/\s+/);
        return variableName === Constants.MockVariableName;
    }

    public async get(name: string): Promise<HttpVariable> {
        const variableName = Constants.MockVariableName;
        const [, field = '', ...args] = name.trim().split(/\s+/);
        const value = this.resolve(field.toLowerCase(), args);
        if (value === undefined) {
            return { name: variableName, warning: ResolveWarningMessage.IncorrectMockVariableFormat };
        }

        return { name: variableName, value };
    }

    public async getAll(): Promise<HttpVariable[]> {
        return [{ name: Constants.MockVariableName }];
    }

    private resolve(field: string, args: string[]): string | undefined {
        switch (field) {
            case 'firstname':
                return this.pick(firstNames);
            case 'lastname':
                return this.pick(lastNames);
            case 'name':
                return `${this.pick(firstNames)} ${this.pick(lastNames)}`;
            case 'username':
                return this.username();
            case 'email':
                return `${this.username()}@${this.pick(emailDomains)}`;
            case 'password':
                return this.password(args[0]);
            case 'city':
                return this.pick(cities);
            case 'country':
                return this.pick(countries);
            case 'company':
                return this.pick(companies);
            case 'word':
                return this.pick(words);
            case 'sentence': {
                const count = this.randomInt(4, 7);
                const sentence: string[] = [];
                for (let i = 0; i < count; i++) {
                    sentence.push(this.pick(words));
                }
                return sentence.join(' ');
            }
            case 'int': {
                if (args.length < 2 || !/^-?\d+$/.test(args[0]) || !/^-?\d+$/.test(args[1])) {
                    return undefined;
                }
                const min = Number(args[0]);
                const max = Number(args[1]);
                if (min >= max) {
                    return undefined;
                }
                return this.randomInt(min, max).toString();
            }
            case 'float': {
                if (args.length < 2 || !this.isNumber(args[0]) || !this.isNumber(args[1])) {
                    return undefined;
                }
                const min = Number(args[0]);
                const max = Number(args[1]);
                if (min >= max) {
                    return undefined;
                }
                return (Math.random() * (max - min) + min).toFixed(2);
            }
            case 'digits': {
                if (args.length < 1 || !/^\d+$/.test(args[0])) {
                    return undefined;
                }
                const length = Number(args[0]);
                if (length < 1 || length > 128) {
                    return undefined;
                }
                let digits = '';
                for (let i = 0; i < length; i++) {
                    digits += this.randomInt(0, 10).toString();
                }
                return digits;
            }
            case 'bool':
                return this.randomInt(0, 2) === 0 ? 'true' : 'false';
            default:
                return undefined;
        }
    }

    private username(): string {
        const first = this.pick(firstNames).toLowerCase();
        const last = this.pick(lastNames).toLowerCase();
        return `${first}.${last}${this.randomInt(1, 100)}`;
    }

    private password(lengthArg?: string): string | undefined {
        let length = 12;
        if (lengthArg !== undefined) {
            if (!/^\d+$/.test(lengthArg)) {
                return undefined;
            }
            length = Number(lengthArg);
            if (length < 4 || length > 128) {
                return undefined;
            }
        }

        const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const digits = '0123456789';
        const all = letters + digits + passwordSymbols;
        const chars: string[] = [];

        for (let i = 0; i < length; i++) {
            chars.push(all[this.randomInt(0, all.length)]);
        }

        // Guarantee at least one digit and one symbol.
        chars[0] = digits[this.randomInt(0, digits.length)];
        chars[1] = passwordSymbols[this.randomInt(0, passwordSymbols.length)];

        // Shuffle so the guaranteed characters are not always at the start.
        for (let i = chars.length - 1; i > 0; i--) {
            const j = this.randomInt(0, i + 1);
            [chars[i], chars[j]] = [chars[j], chars[i]];
        }

        return chars.join('');
    }

    private pick(values: string[]): string {
        return values[this.randomInt(0, values.length)];
    }

    private randomInt(min: number, max: number): number {
        return Math.floor(Math.random() * (max - min)) + min;
    }

    private isNumber(value: string): boolean {
        return /^-?\d+(\.\d+)?$/.test(value);
    }
}
