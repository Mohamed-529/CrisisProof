import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { StatusBadge, formatIST, formatISTDateTime } from '../components/StatusBadge';
import { GeoMapCanvas } from '../components/GeoMapCanvas';
import { CitizenReceiptView } from '../components/CitizenReceiptView';
import { GuidedTour } from '../components/GuidedTour';
import { HomePage } from '../pages/HomePage';
import { EvidenceGraphPage } from '../pages/EvidenceGraphPage';
import { LiveMapPage } from '../pages/LiveMapPage';
import { CitizenPortalPage } from '../pages/CitizenPortalPage';
import { isMeaninglessGibberish } from '../data/citizenTranslations';
import type { ClaimRecord, IncidentDetailResponse, ReportRecord } from '../types';

const SAMPLE_REPORTS: ReportRecord[] = [
  {
    id: 'RPT-01',
    incident_id: 'INC-1',
    modality: 'voice',
    reporter_role: 'Citizen',
    reporter_name: 'Caller 1',
    language: 'en',
    raw_text: 'Water is chest-deep near Railway Road, 10 houses are submerged!',
    transcript: 'Water is chest-deep near Railway Road, 10 houses are submerged!',
    visual_observations: null,
    location_hint: 'Railway Road',
    latitude: null,
    longitude: null,
    media_filename: null,
    media_url: null,
    exif: null,
    extraction_engine: 'gemini-2.5-flash',
    submitted_at: '2026-12-08T09:00:00Z',
  },
  {
    id: 'RPT-02',
    incident_id: 'INC-1',
    modality: 'photo',
    reporter_role: 'Field Volunteer',
    reporter_name: 'Scout 2',
    language: 'en',
    raw_text: 'GPS photo of road flooding',
    transcript: null,
    visual_observations: 'Knee-deep standing water on asphalt',
    location_hint: 'Railway Road',
    latitude: 13.0827,
    longitude: 80.2707,
    media_filename: null,
    media_url: null,
    exif: null,
    extraction_engine: 'gemini-2.5-flash',
    submitted_at: '2026-12-08T09:05:00Z',
  },
];

const SAMPLE_CLAIMS: ClaimRecord[] = [
  {
    id: 'CLM-01',
    incident_id: 'INC-1',
    canonical_key: 'road_water_accumulation',
    text: 'Road has visible standing water accumulation.',
    category: 'hazard',
    evidence_state: 'SUPPORTED',
    state_rationale: 'Corroborated by voice and photo.',
    abstention_reason: null,
    supporting_report_ids: ['RPT-01', 'RPT-02'],
    contradicting_report_ids: [],
    mentioning_report_ids: [],
    deterministic_checks: [],
    what_is_proven: 'Visible road surface flooding.',
    what_is_missing: 'Interior home damage not shown.',
    updated_at: '2026-12-08T09:05:00Z',
  },
  {
    id: 'CLM-02',
    incident_id: 'INC-1',
    canonical_key: 'road_passability_blocked',
    text: 'Water depth is chest-deep and road is completely blocked.',
    category: 'accessibility',
    evidence_state: 'CONFLICTING',
    state_rationale: 'Direct contradiction between RPT-01 and RPT-03.',
    abstention_reason: 'System abstains from resolving contradiction automatically.',
    supporting_report_ids: ['RPT-01'],
    contradicting_report_ids: ['RPT-03'],
    mentioning_report_ids: [],
    deterministic_checks: [],
    what_is_proven: 'Conflicting reports logged.',
    what_is_missing: 'Scout visual verification.',
    updated_at: '2026-12-08T09:06:00Z',
  },
];

const SAMPLE_DETAIL: IncidentDetailResponse = {
  incident: {
    id: 'INC-1',
    title: 'Railway Road Monsoon Flooding',
    region: 'Chennai, Tamil Nadu',
    created_at: '2026-12-08T09:00:00Z',
    report_count: 2,
    claim_count: 2,
    conflict_count: 1,
    unverified_count: 0,
  },
  reports: SAMPLE_REPORTS,
  claims: SAMPLE_CLAIMS,
  graph: {
    nodes: [
      {
        id: 'RPT-01',
        node_type: 'report',
        label: 'RPT-01 (VOICE)',
        subtitle: 'Citizen: Caller 1',
        status: 'VOICE',
        modality: 'voice',
        category: null,
        metadata: {},
      },
      {
        id: 'CLM-01',
        node_type: 'claim',
        label: 'Road has visible standing water accumulation.',
        subtitle: 'SUPPORTED',
        status: 'SUPPORTED',
        modality: null,
        category: 'hazard',
        metadata: {},
      },
    ],
    edges: [
      {
        id: 'edge-1',
        source: 'RPT-01',
        target: 'CLM-01',
        relation: 'SUPPORTS',
        rationale: 'Voice report asserts road flooding.',
      },
    ],
    graph_hash: 'abcdef1234567890',
    stats: {
      total_reports: 2,
      total_claims: 2,
      supported: 1,
      conflicting: 1,
      unverified: 0,
      location_unconfirmed: 0,
      deterministic_checks: 0,
    },
  },
  copilot: {
    headline: 'Active contradiction detected across reports.',
    safety_notice: 'Human-in-the-Loop Advisory Only: CrisisProof never auto-dispatches.',
    alerts: [],
    evidence_gaps: ['Contradiction unresolved on road passability.'],
    verification_prompts: [],
    recommended_actions: ['Dispatch Scout Drone for Visual Check'],
  },
  audit_trail: [],
  gemini_configured: false,
};

describe('StatusBadge claim-level semantics', () => {
  it('renders distinct labels for all independent claim states', () => {
    const { rerender } = render(<StatusBadge state="SUPPORTED" />);
    expect(screen.getByText('SUPPORTED')).toBeTruthy();

    rerender(<StatusBadge state="CONFLICTING" />);
    expect(screen.getByText('CONTRADICTED')).toBeTruthy();

    rerender(<StatusBadge state="UNVERIFIED" />);
    expect(screen.getByText('UNVERIFIED')).toBeTruthy();

    rerender(<StatusBadge state="LOCATION_UNCONFIRMED" />);
    expect(screen.getByText('LOCATION_UNCONFIRMED')).toBeTruthy();
  });

  it('renders INSUFFICIENT_EVIDENCE state cleanly', () => {
    render(<StatusBadge state="INSUFFICIENT_EVIDENCE" />);
    expect(screen.getByText(/INSUFFICIENT/i)).toBeTruthy();
  });
});

describe('IST timestamp formatting', () => {
  it('formats UTC ISO strings into IST', () => {
    const iso = '2026-12-08T09:00:00+00:00';
    expect(formatIST(iso)).toContain('14:30');
    expect(formatIST(iso)).toContain('IST');
    expect(formatISTDateTime(iso)).toContain('IST');
  });
});

describe('GeoMapCanvas location uncertainty rendering', () => {
  it('distinguishes confirmed GPS pins from unconfirmed location zones', () => {
    render(
      <GeoMapCanvas
        reports={SAMPLE_REPORTS}
        claims={SAMPLE_CLAIMS}
        region="Chennai, Tamil Nadu"
      />
    );
    expect(screen.getByText('UNCONFIRMED ZONE')).toBeTruthy();
    expect(screen.getByText('GPS CONFIRMED')).toBeTruthy();
  });

  it('respects layer visibility filters for confirmed and uncertain markers', () => {
    render(
      <GeoMapCanvas
        reports={SAMPLE_REPORTS}
        claims={SAMPLE_CLAIMS}
        region="Chennai, Tamil Nadu"
        showConfirmed={false}
        showUncertain={true}
      />
    );
    expect(screen.getByText('UNCONFIRMED ZONE')).toBeTruthy();
    expect(screen.queryByText('GPS CONFIRMED')).toBeNull();
  });

  it('invokes selection callback when a map pin is clicked', () => {
    const onSelect = vi.fn();
    render(
      <GeoMapCanvas
        reports={SAMPLE_REPORTS}
        claims={SAMPLE_CLAIMS}
        region="Chennai, Tamil Nadu"
        onSelectReport={onSelect}
      />
    );
    const buttons = screen.getAllByRole('button');
    fireEvent.click(buttons[0]);
    expect(onSelect).toHaveBeenCalled();
  });
});

describe('WCAG 2.2 AA accessible alternatives for Evidence Graph and Live Map', () => {
  it('renders screen-reader accessible table summarizing claim states and provenance', () => {
    render(<EvidenceGraphPage detail={SAMPLE_DETAIL} />);
    const region = screen.getByLabelText('Accessible Evidence Graph Summary');
    expect(region).toBeTruthy();
    expect(region.textContent).toContain('CLM-01');
    expect(region.textContent).toContain('SUPPORTED');
    expect(region.textContent).toContain('CONFLICTING');
  });

  it('renders screen-reader accessible location provenance list on LiveMapPage', () => {
    render(
      <LiveMapPage
        detail={SAMPLE_DETAIL}
        onNavigate={vi.fn()}
        onInspectReport={vi.fn()}
      />
    );
    const listRegion = screen.getByLabelText('Accessible Location Provenance List');
    expect(listRegion).toBeTruthy();
    expect(listRegion.textContent).toContain('Location unconfirmed');
    expect(listRegion.textContent).toContain('Confirmed GPS');
  });
});

describe('CitizenPortalPage multilingual accessibility and honest receipt guardrail', () => {
  it('switches document lang attribute for Tamil and Hindi and provides aria-live status', () => {
    const { container } = render(
      <CitizenPortalPage
        detail={SAMPLE_DETAIL}
        activeSubPage="report"
        lastSubmittedReport={null}
        onSubPageChange={vi.fn()}
        onSubmitReport={vi.fn().mockResolvedValue(null)}
        onOpenOperatorWorkspace={vi.fn()}
      />
    );
    const root = container.firstElementChild;
    expect(root?.getAttribute('lang')).toBe('en');

    fireEvent.click(screen.getByRole('button', { name: 'தமிழ்' }));
    expect(root?.getAttribute('lang')).toBe('ta');
    expect(screen.getByText('அவசர அறிக்கையை சமர்ப்பி')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    expect(root?.getAttribute('lang')).toBe('hi');
    expect(screen.getByText('आपातकालीन रिपोर्ट भेजें')).toBeTruthy();

    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('displays honest Received · Pending Verification badge on confirmation receipt', () => {
    render(
      <CitizenPortalPage
        detail={SAMPLE_DETAIL}
        activeSubPage="confirm"
        lastSubmittedReport={SAMPLE_REPORTS[0]}
        onSubPageChange={vi.fn()}
        onSubmitReport={vi.fn().mockResolvedValue(null)}
        onOpenOperatorWorkspace={vi.fn()}
      />
    );
    expect(screen.getAllByText(/Pending Verification/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText('RPT-01').length).toBeGreaterThan(0);
  });
});

describe('HomePage, GuidedTour, CitizenReceiptView & Gibberish Guard', () => {
  it('renders HomePage immediately even while detail is null and switches language', () => {
    const onNav = vi.fn();
    render(<HomePage detail={null} onNavigate={onNav} onStartTour={vi.fn()} />);
    expect(screen.getByText(/Chaos floods the control room/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'தமிழ்' }));
    expect(screen.getByText(/அவசர அறிக்கை சமர்ப்பி/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Open Operator EOC|கட்டுப்பாட்டு மையம் திற/ }));
    expect(onNav).toHaveBeenCalledWith('overview');
  });

  it('navigates GuidedTour steps and closes on Escape key', () => {
    const onClose = vi.fn();
    const onNav = vi.fn();
    render(<GuidedTour open={true} onClose={onClose} onNavigate={onNav} />);
    expect(screen.getByText('Report an Emergency')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));
    expect(screen.getByText('Share What You See')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('renders CitizenReceiptView with honest pending status and graph hash', () => {
    render(
      <CitizenReceiptView
        confirmedReport={SAMPLE_REPORTS[0]}
        claims={SAMPLE_CLAIMS}
        graphHash="abcdef1234567890"
        onAddFollowUp={vi.fn()}
        onOpenOperatorWorkspace={vi.fn()}
      />
    );
    expect(screen.getByText(/Received · Pending Verification/i)).toBeTruthy();
    expect(screen.getByText('abcdef1234567890')).toBeTruthy();
  });

  it('blocks gibberish while allowing English, Tamil, and Hindi reports', () => {
    expect(isMeaninglessGibberish('hjewnuwebfyhwb')).toBe(true);
    expect(isMeaninglessGibberish('aaaaaaa')).toBe(true);
    expect(isMeaninglessGibberish('Water is knee-deep near Railway Road')).toBe(false);
    expect(isMeaninglessGibberish('தண்ணி அதிகமாக உள்ளது')).toBe(false);
    expect(isMeaninglessGibberish('रेलवे रोड पर पानी भरा है')).toBe(false);
  });
});
