/**
 * LLM Security Glossary - VS Code Extension
 * 
 * This extension provides educational pop-ups for OWASP GenAI security
 * terminology. It helps developers ("vibe coders") understand LLM-specific
 * security concepts in context while they code.
 * 
 * KEY EDUCATIONAL CONTEXT:
 * - Prompt injection is the #1 risk in OWASP's LLM Top 10
 * - Layered defences can reduce attack rates by 63-94%
 * - This tool is educational and does NOT replicate commercial SAST products
 */

import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

// =============================================================================
// Type Definitions
// =============================================================================

/**
 * Represents a single glossary term with multilingual support.
 */
interface GlossaryTerm {
    id: string;
    term: string;
    status?: 'standard' | 'approved';  // OWASP approval status
    definition: string;
    definition_zh?: string;  // Chinese translation (optional)
    category: string;
    owaspReference?: string;
    relatedTerms?: string[];
    externalLinks?: Array<{
        title: string;
        url: string;
    }>;
}

/**
 * The complete glossary data structure.
 */
interface GlossaryData {
    version: string;
    lastUpdated: string;
    source: string;
    terms: GlossaryTerm[];
}

// =============================================================================
// Glossary Service
// =============================================================================

/**
 * GlossaryService handles loading, caching, and searching the OWASP GenAI
 * glossary data. It supports offline access via local JSON file.
 */
class GlossaryService {
    private glossaryData: GlossaryData | null = null;
    private glossaryPath: string;
    private termIndex: Map<string, GlossaryTerm> = new Map();

    constructor(extensionPath: string) {
        // Path to the local glossary JSON file bundled with the extension
        this.glossaryPath = path.join(extensionPath, 'data', 'glossary.json');
    }

    /**
     * Load the glossary from the local JSON file.
     * Implements caching to minimize file I/O operations.
     */
    async loadGlossary(): Promise<void> {
        try {
            const fileContent = fs.readFileSync(this.glossaryPath, 'utf-8');
            this.glossaryData = JSON.parse(fileContent) as GlossaryData;
            
            // Build an index for fast term lookup (case-insensitive)
            this.termIndex.clear();
            for (const term of this.glossaryData.terms) {
                // Index by primary term name (lowercase for matching)
                this.termIndex.set(term.term.toLowerCase(), term);
                
                // Also index by ID for programmatic access
                this.termIndex.set(term.id.toLowerCase(), term);
            }
            
            console.log(`LLM Glossary: Loaded ${this.glossaryData.terms.length} terms`);
        } catch (error) {
            console.error('LLM Glossary: Failed to load glossary', error);
            throw new Error(`Failed to load glossary: ${error}`);
        }
    }

    /**
     * Look up a term in the glossary.
     * Supports partial matching and case-insensitive search.
     * 
     * @param searchTerm - The term to look up
     * @returns The matching GlossaryTerm or undefined
     */
    lookupTerm(searchTerm: string): GlossaryTerm | undefined {
        const normalizedSearch = searchTerm.toLowerCase().trim();
        
        // Exact match first
        if (this.termIndex.has(normalizedSearch)) {
            return this.termIndex.get(normalizedSearch);
        }
        
        // Partial match - find terms that contain the search string
        for (const [key, term] of this.termIndex) {
            if (key.includes(normalizedSearch) || normalizedSearch.includes(key)) {
                return term;
            }
        }
        
        return undefined;
    }

    /**
     * Get all terms in the glossary.
     */
    getAllTerms(): GlossaryTerm[] {
        return this.glossaryData?.terms || [];
    }

    /**
     * Get terms by category.
     */
    getTermsByCategory(category: string): GlossaryTerm[] {
        return this.getAllTerms().filter(
            term => term.category.toLowerCase() === category.toLowerCase()
        );
    }

    /**
     * Refresh the glossary cache by reloading from file.
     */
    async refresh(): Promise<void> {
        await this.loadGlossary();
    }
}

// =============================================================================
// UI Components
// =============================================================================

/**
 * Format a glossary term as a Markdown string for display in a popup.
 * 
 * @param term - The glossary term to format
 * @param language - The display language (en or zh)
 * @param showRelated - Whether to show related terms
 */
function formatTermAsMarkdown(
    term: GlossaryTerm,
    language: string = 'en',
    showRelated: boolean = true
): vscode.MarkdownString {
    const md = new vscode.MarkdownString();
    md.isTrusted = true;
    md.supportHtml = true;

    // Title
    md.appendMarkdown(`## ${term.term}\n\n`);
    
    // Category badge
    md.appendMarkdown(`**Category:** \`${term.category}\`\n\n`);
    
    // Definition (with language support)
    const definition = language === 'zh' && term.definition_zh 
        ? term.definition_zh 
        : term.definition;
    md.appendMarkdown(`${definition}\n\n`);
    
    // OWASP reference if available
    if (term.owaspReference) {
        md.appendMarkdown(`---\n\n`);
        md.appendMarkdown(`**OWASP Reference:** ${term.owaspReference}\n\n`);
    }
    
    // Related terms
    if (showRelated && term.relatedTerms && term.relatedTerms.length > 0) {
        md.appendMarkdown(`**Related Terms:** `);
        md.appendMarkdown(term.relatedTerms.map(t => `\`${t}\``).join(', '));
        md.appendMarkdown(`\n\n`);
    }
    
    // External links
    if (term.externalLinks && term.externalLinks.length > 0) {
        md.appendMarkdown(`**Learn More:**\n`);
        for (const link of term.externalLinks) {
            md.appendMarkdown(`- [${link.title}](${link.url})\n`);
        }
    }

    return md;
}

/**
 * Show a QuickPick list of all glossary terms.
 */
async function showTermQuickPick(
    glossaryService: GlossaryService
): Promise<GlossaryTerm | undefined> {
    const terms = glossaryService.getAllTerms();
    
    const items = terms.map(term => ({
        label: term.term,
        description: term.category,
        detail: term.definition.substring(0, 100) + '...',
        term: term
    }));
    
    const selected = await vscode.window.showQuickPick(items, {
        placeHolder: 'Search for an LLM security term...',
        matchOnDescription: true,
        matchOnDetail: true
    });
    
    return selected?.term;
}

// =============================================================================
// Extension Activation
// =============================================================================

let glossaryService: GlossaryService;

/**
 * Called when the extension is activated.
 * Sets up commands and loads the glossary data.
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
    console.log('LLM Security Glossary extension is now active');

    // Initialize the glossary service
    glossaryService = new GlossaryService(context.extensionPath);
    
    try {
        await glossaryService.loadGlossary();
    } catch (error) {
        vscode.window.showErrorMessage(
            `Failed to load LLM Security Glossary: ${error}`
        );
        return;
    }

    // -------------------------------------------------------------------------
    // Command: Look up selected term
    // -------------------------------------------------------------------------
    const lookupTermCommand = vscode.commands.registerCommand(
        'llmGlossary.lookupTerm',
        async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showInformationMessage('No active text editor');
                return;
            }

            // Get the selected text
            const selection = editor.selection;
            const selectedText = editor.document.getText(selection).trim();

            if (!selectedText) {
                vscode.window.showInformationMessage(
                    'Please select a term to look up'
                );
                return;
            }

            // Look up the term
            const term = glossaryService.lookupTerm(selectedText);
            
            if (term) {
                // Get configuration settings
                const config = vscode.workspace.getConfiguration('llmGlossary');
                const language = config.get<string>('language', 'en');
                const showRelated = config.get<boolean>('showRelatedTerms', true);
                
                // Format and display the definition
                const markdown = formatTermAsMarkdown(term, language, showRelated);
                
                // Show as a hover-like popup using showInformationMessage with markdown
                // For a richer experience, we use a WebviewPanel
                showTermPopup(context, term, language);
            } else {
                vscode.window.showInformationMessage(
                    `Term "${selectedText}" not found in the LLM Security Glossary`
                );
            }
        }
    );

    // -------------------------------------------------------------------------
    // Command: Show all terms
    // -------------------------------------------------------------------------
    const showAllTermsCommand = vscode.commands.registerCommand(
        'llmGlossary.showAllTerms',
        async () => {
            const term = await showTermQuickPick(glossaryService);
            
            if (term) {
                const config = vscode.workspace.getConfiguration('llmGlossary');
                const language = config.get<string>('language', 'en');
                showTermPopup(context, term, language);
            }
        }
    );

    // -------------------------------------------------------------------------
    // Command: Refresh glossary cache
    // -------------------------------------------------------------------------
    const refreshGlossaryCommand = vscode.commands.registerCommand(
        'llmGlossary.refreshGlossary',
        async () => {
            try {
                await glossaryService.refresh();
                vscode.window.showInformationMessage(
                    'LLM Security Glossary refreshed successfully'
                );
            } catch (error) {
                vscode.window.showErrorMessage(
                    `Failed to refresh glossary: ${error}`
                );
            }
        }
    );

    // Register all commands
    context.subscriptions.push(
        lookupTermCommand,
        showAllTermsCommand,
        refreshGlossaryCommand
    );

    // -------------------------------------------------------------------------
    // Hover Provider (Optional enhancement for inline definitions)
    // -------------------------------------------------------------------------
    const hoverProvider = vscode.languages.registerHoverProvider(
        { scheme: 'file' },  // All file types
        {
            provideHover(document: vscode.TextDocument, position: vscode.Position) {
                // Get the word at the current position
                const wordRange = document.getWordRangeAtPosition(position);
                if (!wordRange) {
                    return null;
                }

                const word = document.getText(wordRange);
                const term = glossaryService.lookupTerm(word);

                if (term) {
                    const config = vscode.workspace.getConfiguration('llmGlossary');
                    const language = config.get<string>('language', 'en');
                    const showRelated = config.get<boolean>('showRelatedTerms', true);
                    
                    return new vscode.Hover(
                        formatTermAsMarkdown(term, language, showRelated)
                    );
                }

                return null;
            }
        }
    );

    context.subscriptions.push(hoverProvider);
}

/**
 * Show a term definition in a popup panel.
 */
function showTermPopup(
    context: vscode.ExtensionContext,
    term: GlossaryTerm,
    language: string
): void {
    // Create a webview panel for rich display
    const panel = vscode.window.createWebviewPanel(
        'llmGlossaryTerm',
        `Glossary: ${term.term}`,
        vscode.ViewColumn.Beside,
        {
            enableScripts: false,
            retainContextWhenHidden: false
        }
    );

    // Generate HTML content for the popup
    panel.webview.html = generateTermHtml(term, language);
}

/**
 * Generate HTML content for a term popup.
 */
function generateTermHtml(term: GlossaryTerm, language: string): string {
    const definition = language === 'zh' && term.definition_zh 
        ? term.definition_zh 
        : term.definition;

    // Status badge based on OWASP approval status
    const statusBadge = term.status === 'approved' 
        ? '<span class="status approved">✅ Approved</span>'
        : term.status === 'standard'
        ? '<span class="status standard">🔷 Standard</span>'
        : '';

    const relatedHtml = term.relatedTerms && term.relatedTerms.length > 0
        ? `<p><strong>Related Terms:</strong> ${term.relatedTerms.map(t => `<code>${t}</code>`).join(', ')}</p>`
        : '';

    const linksHtml = term.externalLinks && term.externalLinks.length > 0
        ? `<h3>📚 Sources & Learn More</h3><ul class="sources">${term.externalLinks.map(l => `<li><a href="${l.url}" target="_blank">${l.title}</a></li>`).join('')}</ul>`
        : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${term.term}</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            padding: 20px;
            line-height: 1.6;
            color: var(--vscode-editor-foreground);
            background: var(--vscode-editor-background);
        }
        h1 {
            color: var(--vscode-textLink-foreground);
            border-bottom: 2px solid var(--vscode-textLink-foreground);
            padding-bottom: 10px;
            margin-bottom: 12px;
        }
        .badges {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
            margin-bottom: 16px;
        }
        .category {
            display: inline-block;
            background: var(--vscode-badge-background);
            color: var(--vscode-badge-foreground);
            padding: 4px 12px;
            border-radius: 12px;
            font-size: 0.85em;
        }
        .status {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 12px;
            font-size: 0.85em;
        }
        .status.approved {
            background: #d1fae5;
            color: #065f46;
        }
        .status.standard {
            background: #dbeafe;
            color: #1e40af;
        }
        .definition {
            font-size: 1.1em;
            margin: 20px 0;
            padding: 16px;
            background: var(--vscode-textBlockQuote-background);
            border-left: 4px solid var(--vscode-textLink-foreground);
            border-radius: 4px;
        }
        code {
            background: var(--vscode-textCodeBlock-background);
            padding: 2px 6px;
            border-radius: 4px;
        }
        .owasp-ref {
            background: #fef3c7;
            color: #92400e;
            padding: 12px;
            border-radius: 8px;
            margin: 16px 0;
        }
        a {
            color: var(--vscode-textLink-foreground);
        }
        h3 {
            margin-top: 24px;
            color: var(--vscode-textLink-foreground);
        }
        ul {
            padding-left: 20px;
        }
        ul.sources {
            background: var(--vscode-textBlockQuote-background);
            padding: 12px 12px 12px 32px;
            border-radius: 8px;
        }
        li {
            margin: 8px 0;
        }
        .footer {
            margin-top: 24px;
            padding-top: 16px;
            border-top: 1px solid var(--vscode-panel-border);
            font-size: 0.85em;
            color: var(--vscode-descriptionForeground);
        }
        .footer a {
            color: var(--vscode-textLink-foreground);
        }
    </style>
</head>
<body>
    <h1>${term.term}</h1>
    <div class="badges">
        <span class="category">${term.category}</span>
        ${statusBadge}
    </div>
    <div class="definition">${definition}</div>
    ${term.owaspReference ? `<div class="owasp-ref"><strong>🛡️ OWASP Reference:</strong> ${term.owaspReference}</div>` : ''}
    ${relatedHtml}
    ${linksHtml}
    <div class="footer">
        <p>From the <a href="https://genai.owasp.org/glossary/" target="_blank">OWASP GenAI Security Glossary</a> | Educational Purpose Only</p>
    </div>
</body>
</html>`;
}

/**
 * Called when the extension is deactivated.
 */
export function deactivate(): void {
    console.log('LLM Security Glossary extension deactivated');
}
