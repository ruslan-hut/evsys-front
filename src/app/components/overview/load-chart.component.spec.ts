import { TestBed } from '@angular/core/testing';
import { LoadChartComponent } from './load-chart.component';
import { LanguageService } from '../../service/language.service';
import { LoadPoint } from '../../models/dashboard';

describe('LoadChartComponent', () => {
  function create(points: LoadPoint[], from: Date, until: Date, bucketMinutes: number) {
    TestBed.configureTestingModule({
      imports: [LoadChartComponent],
      providers: [{ provide: LanguageService, useValue: { current: 'en' } }]
    });
    const fixture = TestBed.createComponent(LoadChartComponent);
    fixture.componentRef.setInput('points', points);
    fixture.componentRef.setInput('from', from);
    fixture.componentRef.setInput('until', until);
    fixture.componentRef.setInput('bucketMinutes', bucketMinutes);
    return fixture.componentInstance;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('fills every bucket of the window, idle ones at zero', () => {
    const chart = create([
      { time: '2026-12-04T11:50:00Z', power_w: 7400, max_power_w: 11000 },
      { time: '2026-12-04T12:00:00Z', power_w: 2000, max_power_w: 2000 },
    ], new Date('2026-12-04T00:00:00Z'), new Date('2026-12-04T12:02:00Z'), 5);

    const series = chart.series()[0].series;
    expect(series.length).toBe(145);
    expect(series[0].name).toEqual(new Date('2026-12-04T00:00:00Z'));
    expect(series[144].value).toBe(2);
    expect(series[143].value).toBe(0);
    expect(series[142].value).toBe(7.4);
    expect(series[142].extra.peak).toBe(11);
  });

  it('buckets a longer period by the bucket it was asked for', () => {
    const chart = create([
      { time: '2026-12-02T08:00:00Z', power_w: 3000, max_power_w: 22000 },
    ], new Date('2026-11-28T00:00:00Z'), new Date('2026-12-04T15:00:00Z'), 240);

    const series = chart.series()[0].series;
    expect(series.length).toBe(6 * 6 + 4);
    expect(series.find(p => p.value > 0)?.name).toEqual(new Date('2026-12-02T08:00:00Z'));
  });

  it('puts ticks on local midnights across days and on whole hours within one', () => {
    const from = new Date(2026, 10, 28, 0, 0, 0);
    const week = create([], from, new Date(2026, 11, 4, 15, 0, 0), 60);
    expect(week.xTicks()?.map(d => d.getDate())).toEqual([28, 29, 30, 1, 2, 3, 4]);
    TestBed.resetTestingModule();

    const month = create([], new Date(2026, 10, 5, 0, 0, 0), new Date(2026, 11, 4, 15, 0, 0), 240);
    expect(month.xTicks()!.length).toBeLessThanOrEqual(11);
    TestBed.resetTestingModule();

    const today = create([], new Date(2026, 11, 4, 0, 0, 0), new Date(2026, 11, 4, 15, 0, 0), 5);
    expect(today.xTicks().map(d => d.getHours())).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
  });
});
