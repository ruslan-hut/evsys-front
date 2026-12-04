import { TestBed } from '@angular/core/testing';
import { LoadChartComponent } from './load-chart.component';
import { LanguageService } from '../../service/language.service';

describe('LoadChartComponent', () => {
  function create(points: { time: string; power_w: number; max_power_w: number }[], until: Date) {
    TestBed.configureTestingModule({
      imports: [LoadChartComponent],
      providers: [{ provide: LanguageService, useValue: { current: 'en' } }]
    });
    const fixture = TestBed.createComponent(LoadChartComponent);
    fixture.componentRef.setInput('points', points);
    fixture.componentRef.setInput('until', until);
    return fixture.componentInstance;
  }

  it('fills every 5 minute bucket of the 12 hour window, idle ones at zero', () => {
    const until = new Date('2026-12-04T12:02:00Z');
    const chart = create([
      { time: '2026-12-04T11:50:00Z', power_w: 7400, max_power_w: 11000 },
      { time: '2026-12-04T12:00:00Z', power_w: 2000, max_power_w: 2000 },
    ], until);

    const series = chart.series()[0].series;
    expect(series.length).toBe(144);
    expect(series[143].name).toEqual(new Date('2026-12-04T12:00:00Z'));
    expect(series[143].value).toBe(2);
    expect(series[142].value).toBe(0);
    expect(series[141].value).toBe(7.4);
    expect(series[0].name).toEqual(new Date('2026-12-04T00:05:00Z'));
  });
});
