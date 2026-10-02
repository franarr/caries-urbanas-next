import { describe, expect, it } from 'vitest';
import { escapeHtml } from './html-escape';

describe('escapeHtml', () => {
  it('escapa los caracteres que abren markup o atributos', () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(escapeHtml(`O'Higgins & "Cía" \`x\``)).toBe('O&#39;Higgins &amp; &quot;Cía&quot; &#96;x&#96;');
  });

  it('escapa el & primero, sin doble escape', () => {
    expect(escapeHtml('&lt;')).toBe('&amp;lt;');
    expect(escapeHtml('a < b && c > d')).toBe('a &lt; b &amp;&amp; c &gt; d');
  });

  it('deja intactos los textos normales, con tildes y números', () => {
    expect(escapeHtml('San Martín 1234, Barrio Sur')).toBe('San Martín 1234, Barrio Sur');
    expect(escapeHtml(1234)).toBe('1234');
  });

  it('nulos e indefinidos son texto vacío', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('un valor escapado no contiene markup interpretable', () => {
    const peligroso = '"><script>alert(1)</script><"';
    expect(escapeHtml(peligroso)).not.toMatch(/[<>"]/);
  });
});
