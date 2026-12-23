import { describe, expect, it } from 'vitest';
import { runTool, toolNames } from '../tools';

describe('assistant tools and roles', () => {
  it('gives KPIs only to staffing managers and Leadership', () => {
    expect(toolNames('account_lead')).not.toContain('get_kpis');
    expect(toolNames('staffing_manager')).toContain('get_kpis');
    expect(toolNames('leadership')).toContain('get_kpis');
  });

  it('refuses a tool the role does not have, without running it', () => {
    const result = runTool('get_kpis', {}, { userId: 'al01', role: 'account_lead' }) as { error: string };
    expect(result.error).toMatch(/not allowed/);
  });

  it('never exposes a tool that changes staffing directly', () => {
    const names = toolNames('leadership');
    expect(names.filter((n) => /assign|apply|delete|update/.test(n))).toEqual([]);
  });
});
