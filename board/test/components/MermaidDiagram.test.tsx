// @vitest-environment jsdom

// A ```mermaid block drawn as its diagram: Mermaid in strict mode, the page's theme,
// and the source with the reason when it cannot be drawn. Mermaid itself needs a real
// layout engine, so it is replaced by a stand-in here.

import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock('mermaid', () => ({ default: mermaid }));
import { MermaidDiagram } from '@/app/components/MermaidDiagram';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  document.documentElement.removeAttribute('data-theme');
});

describe('MermaidDiagram', () => {
  it('draws the diagram Mermaid renders, in strict mode', async () => {
    mermaid.render.mockResolvedValue({ svg: '<svg data-testid="drawn"><g></g></svg>' });
    render(<MermaidDiagram code={'flowchart LR\n  A --> B'} />);
    expect(await screen.findByTestId('drawn')).toBeInTheDocument();
    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ startOnLoad: false, securityLevel: 'strict', theme: 'default' }),
    );
    expect(mermaid.render).toHaveBeenCalledWith(
      expect.stringMatching(/^mermaid-[A-Za-z0-9_-]+$/),
      'flowchart LR\n  A --> B',
    );
    expect(screen.getByRole('figure', { name: 'Diagram' })).toHaveAttribute('aria-busy', 'false');
  });

  it('follows a dark theme', async () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    mermaid.render.mockResolvedValue({ svg: '<svg></svg>' });
    render(<MermaidDiagram code="graph TD; A-->B" />);
    await waitFor(() =>
      expect(mermaid.initialize).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark' })),
    );
  });

  it('shows the source and the reason when the diagram cannot be drawn', async () => {
    mermaid.render.mockRejectedValue(new Error('Parse error on line 2'));
    render(<MermaidDiagram code="flowchart LR\n  A -->" />);
    expect(await screen.findByRole('note')).toHaveTextContent(
      'This diagram could not be drawn: Parse error on line 2',
    );
    expect(screen.getByText(/flowchart LR/).tagName).toBe('CODE');
  });
});
