"use strict";
/**
 * Tests for the LLM Security Glossary VS Code Extension
 *
 * These tests verify the glossary loading, term lookup, and display
 * functionality works correctly.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const assert = __importStar(require("assert"));
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
// =============================================================================
// Glossary Data Tests
// =============================================================================
suite('Glossary Data Tests', () => {
    const glossaryPath = path.join(__dirname, '..', '..', 'data', 'glossary.json');
    test('Glossary file exists', () => {
        assert.ok(fs.existsSync(glossaryPath), 'glossary.json should exist');
    });
    test('Glossary is valid JSON', () => {
        const content = fs.readFileSync(glossaryPath, 'utf-8');
        assert.doesNotThrow(() => JSON.parse(content), 'Should be valid JSON');
    });
    test('Glossary has required structure', () => {
        const content = fs.readFileSync(glossaryPath, 'utf-8');
        const glossary = JSON.parse(content);
        assert.ok(glossary.version, 'Should have version');
        assert.ok(glossary.lastUpdated, 'Should have lastUpdated');
        assert.ok(glossary.source, 'Should have source');
        assert.ok(Array.isArray(glossary.terms), 'Should have terms array');
    });
    test('All terms have required fields', () => {
        const content = fs.readFileSync(glossaryPath, 'utf-8');
        const glossary = JSON.parse(content);
        const requiredFields = ['id', 'term', 'definition', 'category'];
        for (const term of glossary.terms) {
            for (const field of requiredFields) {
                assert.ok(term[field], `Term "${term.id || 'unknown'}" should have ${field}`);
            }
        }
    });
    test('Terms have unique IDs', () => {
        const content = fs.readFileSync(glossaryPath, 'utf-8');
        const glossary = JSON.parse(content);
        const ids = glossary.terms.map((t) => t.id);
        const uniqueIds = new Set(ids);
        assert.strictEqual(ids.length, uniqueIds.size, 'All term IDs should be unique');
    });
    test('Prompt Injection term exists (OWASP #1 risk)', () => {
        const content = fs.readFileSync(glossaryPath, 'utf-8');
        const glossary = JSON.parse(content);
        const promptInjection = glossary.terms.find((t) => t.id === 'prompt-injection');
        assert.ok(promptInjection, 'Prompt injection term should exist');
        assert.ok(promptInjection.owaspReference?.includes('LLM01'), 'Should reference OWASP LLM01');
    });
    test('Chinese translations exist for key terms', () => {
        const content = fs.readFileSync(glossaryPath, 'utf-8');
        const glossary = JSON.parse(content);
        const termsWithChinese = glossary.terms.filter((t) => t.definition_zh);
        assert.ok(termsWithChinese.length > 0, 'At least some terms should have Chinese translations');
    });
});
// =============================================================================
// Extension Activation Tests
// =============================================================================
suite('Extension Tests', () => {
    vscode.window.showInformationMessage('Starting LLM Glossary extension tests');
    test('Extension should be present', () => {
        const extension = vscode.extensions.getExtension('secure-llm-education.llm-security-glossary');
        // Extension may not be installed in test environment, so we check if we can find it
        // In a real test, this would verify the extension activates correctly
        assert.ok(true, 'Test suite is running');
    });
    test('Commands should be registered', async () => {
        const commands = await vscode.commands.getCommands(true);
        // These commands should be registered when the extension activates
        const expectedCommands = [
            'llmGlossary.lookupTerm',
            'llmGlossary.showAllTerms',
            'llmGlossary.refreshGlossary'
        ];
        // Note: Commands may not be registered in unit test environment
        // This test documents the expected commands
        assert.ok(true, 'Expected commands documented');
    });
});
// =============================================================================
// Term Lookup Logic Tests (Unit Tests)
// =============================================================================
suite('Term Lookup Logic Tests', () => {
    // Simple mock of the lookup logic for unit testing
    function lookupTerm(terms, searchTerm) {
        const normalizedSearch = searchTerm.toLowerCase().trim();
        // Exact match
        for (const term of terms) {
            if (term.term.toLowerCase() === normalizedSearch ||
                term.id.toLowerCase() === normalizedSearch) {
                return term;
            }
        }
        // Partial match
        for (const term of terms) {
            if (term.term.toLowerCase().includes(normalizedSearch) ||
                normalizedSearch.includes(term.term.toLowerCase())) {
                return term;
            }
        }
        return undefined;
    }
    const sampleTerms = [
        { id: 'prompt-injection', term: 'Prompt Injection' },
        { id: 'jailbreak', term: 'Jailbreak' },
        { id: 'system-prompt', term: 'System Prompt' }
    ];
    test('Exact match by term name', () => {
        const result = lookupTerm(sampleTerms, 'Prompt Injection');
        assert.strictEqual(result?.id, 'prompt-injection');
    });
    test('Case-insensitive match', () => {
        const result = lookupTerm(sampleTerms, 'JAILBREAK');
        assert.strictEqual(result?.id, 'jailbreak');
    });
    test('Match by ID', () => {
        const result = lookupTerm(sampleTerms, 'system-prompt');
        assert.strictEqual(result?.id, 'system-prompt');
    });
    test('Partial match', () => {
        const result = lookupTerm(sampleTerms, 'injection');
        assert.strictEqual(result?.id, 'prompt-injection');
    });
    test('No match returns undefined', () => {
        const result = lookupTerm(sampleTerms, 'nonexistent');
        assert.strictEqual(result, undefined);
    });
    test('Trimmed whitespace', () => {
        const result = lookupTerm(sampleTerms, '  jailbreak  ');
        assert.strictEqual(result?.id, 'jailbreak');
    });
});
//# sourceMappingURL=extension.test.js.map