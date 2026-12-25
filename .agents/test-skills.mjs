import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const AGENTS_DIR = new URL('./', import.meta.url).pathname;
const SKILLS_DIR = resolve(AGENTS_DIR, 'skills');

function listMarkdownFiles(dir) {
	const out = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) out.push(...listMarkdownFiles(full));
		else if (entry.endsWith('.md')) out.push(full);
	}
	return out;
}

test('workspace skills have valid frontmatter, resolved links, balanced fences and public hygiene', () => {
	assert.ok(existsSync(SKILLS_DIR), '.agents/skills directory must exist');
	const skillDirs = readdirSync(SKILLS_DIR).filter((name) =>
		statSync(join(SKILLS_DIR, name)).isDirectory()
	);
	assert.ok(skillDirs.includes('rust-wasm'), 'expected rust-wasm skill directory');

	for (const skillName of skillDirs) {
		const skillDir = join(SKILLS_DIR, skillName);
		const skillFile = join(skillDir, 'SKILL.md');
		assert.ok(existsSync(skillFile), `${skillName}: missing SKILL.md`);

		const content = readFileSync(skillFile, 'utf8');
		const fm = /^---\n([\s\S]*?)\n---\n/.exec(content);
		assert.ok(fm, `${skillName}: SKILL.md must start with YAML frontmatter`);
		const nameMatch = /^name:\s*([a-z0-9-]+)\s*$/m.exec(fm[1]);
		assert.equal(nameMatch?.[1], skillName, `${skillName}: frontmatter name must match folder name`);
		assert.match(fm[1], /^description:\s*\S+/m, `${skillName}: frontmatter must declare description`);

		const mdFiles = listMarkdownFiles(skillDir);
		assert.ok(mdFiles.length >= 2, `${skillName}: expected SKILL.md plus references`);

		for (const file of mdFiles) {
			const text = readFileSync(file, 'utf8');
			assert.ok(text.trim().length > 0, `${file} must not be empty`);

			// Verifica cercas de código balanceadas (evita truncamento acidental em edições futuras).
			const fences = text.match(/^```/gm) ?? [];
			assert.equal(fences.length % 2, 0, `${file}: unbalanced markdown code fences`);

			// Garante higiene de repositório público: sem artefatos do Docs nem URLs privadas.
			assert.doesNotMatch(text, /\[smart-chip\]/, `${file}: contains Docs export artifact`);
			assert.doesNotMatch(
				text,
				/docs\.google\.com|drive\.google\.com|notebook\.google\.com|Golden Eval Suite/i,
				`${file}: must not contain private Drive/NotebookLM links or eval suite references`
			);

			// Todos os links relativos para referências locais devem apontar para arquivos existentes.
			for (const [, relTarget] of text.matchAll(/\]\((\.\/[^)#]+)\)/g)) {
				const resolved = resolve(dirname(file), relTarget);
				assert.ok(existsSync(resolved), `${file}: broken relative link ${relTarget}`);
			}
		}
	}
});
