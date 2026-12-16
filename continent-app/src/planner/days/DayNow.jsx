import React, { useRef } from 'react';
import { addDays } from '../../lib/dates.js';
import { geoLines } from '../../lib/geocode.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import {
  ArrowLeftIcon, ArrowRightIcon, BedIcon, CalendarIcon, ClockIcon, CloseIcon, CrosshairIcon,
  HomeIcon, MapPinIcon, PlusIcon, RouteIcon, SearchIcon, SunIcon, TownIcon,
} from '../../components/Icons.jsx';
import { StepTitle } from '../flow/PlanStage.jsx';
import { hasImminentTrip, sortTripsByStatus, tripStatus } from '../DayTripCards.jsx';
import { dayGoal } from './dayNow.js';
import '../../styles/99-plan-r2-sheet.css';

/**
 * "Plan je dag", the day page's start (K1 Plan round 2, lane S, comp
 * final-13, owner a03 "if there is no journey yet, ensure that this is also
 * captured"). It holds what the old first step held (the search for where
 * the day starts, my location, the stays of a coming trip, the recent
 * starts, the day plans and the account's trips) in the round 2 look, and
 * adds the empty state for no trip under way. No sign-in wall: a guest
 * plans today here; signing in stays for the account's saved trips.
 *
 * "Plan vandaag" sets the date and goes on to the ideas; a date the start
 * cannot take (a trip's stay outside its window) goes to the days step.
 */
export function DayNow({
  t, today, canLocate, locBusy, locErr, useMyLocation,
  stayQuery, setStayQuery, stayResults, staySearching, searchStay, stayCursor, setStayCursor,
  stayResultRefs, onStayKeyDown, onStayFocus, onStayBlur, pickResult,
  newStayPoint, startName, clearStart, newStartDate, setNewStartDate,
  dayWindowUsable, dayDateMin, dayDateMax, newStayWindow,
  upcomingStays, pickUpcomingStay, recentStays, pickRecentStay, fmtDate,
  dayPlans, tripCards, savedPlans, signedIn, authConfigured, onRequestAuth,
  onLeave, onClose, onAddTrip, goTo,
}) {
  const searchRef = useRef(null);
  const tomorrow = addDays(today, 1);
  const underWay = signedIn && hasImminentTrip(savedPlans || [], today);
  const liveTrips = signedIn
    ? sortTripsByStatus(savedPlans || [], today).filter((p) => tripStatus(p, today).kind !== 'past')
    : [];
  const goal = dayGoal({
    hasStart: Boolean(newStayPoint), date: newStartDate, today,
    window: newStayWindow && dayWindowUsable ? { min: dayDateMin, max: dayDateMax } : null,
  });
  const ctaLabel = t({ today: 'ps.r2.planToday', tomorrow: 'ps.r2.planTomorrow' }[goal.day] || 'ps.r2.pickDay');
  const go = () => {
    if (goal.step === 'start') { searchRef.current?.focus(); return; }
    goTo(goal.step);
  };
  const quick = [
    ...upcomingStays.map((r) => ({ key: r.key, Icon: RouteIcon, label: r.name, line: t('day.tripFrom', { date: fmtDate(r.from) }), onClick: () => pickUpcomingStay(r) })),
    ...recentStays.map((r) => ({ key: r.key, Icon: ClockIcon, label: r.label, line: '', onClick: () => pickRecentStay(r) })),
  ];

  return (
    <div className="ps2-day">
      <div className="ps2-day-in">
        <div className="ps2-day-top">
          <Pressable className="ps2-disc" haptic="tick" aria-label={t('wizard.back')} onClick={onLeave}><ArrowLeftIcon size={22} /></Pressable>
          {onClose && <Pressable className="ps2-disc" haptic="tick" aria-label={t('ps.r2.close')} onClick={onClose}><CloseIcon size={20} /></Pressable>}
        </div>
        <StepTitle text={t('ps.r2.dayTitle')} />

        {newStayPoint ? (
          <div className="ps2-chosen">
            <MapPinIcon size={20} />
            <span className="ps2-chosen-t">
              {newStayPoint.shortLabel || newStayPoint.label}
              {startName && startName !== (newStayPoint.shortLabel || newStayPoint.label) && <small>{startName}</small>}
            </span>
            <Pressable className="ps2-pill" haptic="tick" onClick={clearStart}>{t('day.change')}</Pressable>
          </div>
        ) : (
          <div className="ps2-search">
            <SearchIcon size={20} />
            <input
              ref={searchRef}
              type="text"
              value={stayQuery}
              onChange={(e) => setStayQuery(e.target.value)}
              onKeyDown={onStayKeyDown}
              onFocus={onStayFocus}
              onBlur={onStayBlur}
              placeholder={t('ps.r2.daySearch')}
              aria-label={t('day.stayAria')}
              role="combobox"
              aria-expanded={Boolean(stayResults?.length)}
              aria-controls="day-stay-results"
              aria-autocomplete="list"
            />
            {stayQuery.trim().length >= 3 && (
              <Pressable className="ps2-pill" haptic="tick" onClick={searchStay} disabled={staySearching}>
                {staySearching ? t('day.searching') : t('day.find')}
              </Pressable>
            )}
          </div>
        )}

        <div className="ps2-chips">
          {canLocate && !newStayPoint && (
            <Pressable className="ps2-pill is-on" haptic="tick" onClick={useMyLocation} disabled={locBusy}>
              <CrosshairIcon size={18} />{locBusy ? t('day.locating') : t('ps.r2.myLocation')}
            </Pressable>
          )}
          {[[today, 'ps.r2.today'], [tomorrow, 'ps.r2.tomorrow']].map(([iso, key]) => (
            <Pressable key={key} className="ps2-pill" haptic="tick" aria-pressed={newStartDate === iso} onClick={() => setNewStartDate(iso)}>
              <CalendarIcon size={16} />{t(key)}
            </Pressable>
          ))}
        </div>
        {locErr && <p className="ps2-day-note" role="status">{locErr}</p>}

        {!newStayPoint && stayResults && (stayResults.length ? (
          <ul className="ps2-hits" id="day-stay-results" role="listbox" aria-label={t('day.stayAria')}>
            {stayResults.map((r, i) => {
              const lines = geoLines(r);
              const KindIcon = r.kind === 'hotel' ? BedIcon : r.kind === 'town' ? TownIcon : HomeIcon;
              return (
                <li key={i} role="presentation">
                  <Pressable
                    ref={(el) => { stayResultRefs.current[i] = el; }}
                    className="ps2-row"
                    role="option"
                    aria-selected={stayCursor === i}
                    onFocus={() => setStayCursor(i)}
                    onKeyDown={onStayKeyDown}
                    onClick={() => pickResult(r)}
                  >
                    <span className="ps2-row-ic" aria-hidden="true"><KindIcon size={18} /></span>
                    <span className="ps2-row-nm">{lines.title || r.shortLabel || r.label}{lines.rest && <small>{lines.rest}</small>}</span>
                  </Pressable>
                </li>
              );
            })}
          </ul>
        ) : <p className="ps2-day-note">{t('day.noAddressMatchTown')}</p>)}

        {!newStayPoint && !stayResults && quick.length > 0 && (
          <ul className="ps2-hits">
            {quick.map((r) => (
              <li key={r.key}>
                <Pressable className="ps2-row" haptic="tick" onClick={r.onClick}>
                  <span className="ps2-row-ic" aria-hidden="true"><r.Icon size={18} /></span>
                  <span className="ps2-row-nm">{r.label}{r.line && <small>{r.line}</small>}</span>
                </Pressable>
              </li>
            ))}
          </ul>
        )}

        {!underWay && (
          <section className="ps2-es" aria-labelledby="ps2-no-trip">
            <span className="ps2-pc" aria-hidden="true">
              <span className="ps2-pc-back" />
              <span className="ps2-pc-front">
                <span className="ps2-pc-day">{t('ps.r2.today')}</span>
                <span className="ps2-pc-lines"><i style={{ width: '70%' }} /><i style={{ width: '85%' }} /><i style={{ width: '55%' }} /></span>
                <span className="ps2-pc-stamp"><SunIcon size={26} /></span>
              </span>
            </span>
            <h2 className="ps2-es-t" id="ps2-no-trip">{t('ps.r2.noTrip')}</h2>
            <p className="ps2-es-l">{t('ps.r2.noTripLine')}</p>
            <div className="ps2-es-go">
              <Pressable className="ps2-pill" haptic="tick" onClick={onAddTrip}><PlusIcon size={16} />{t('ps.r2.addTrip')}</Pressable>
              {authConfigured && !signedIn && (
                <Pressable className="ps2-pill" haptic="tick" onClick={onRequestAuth}><HouseIcon.profile size={16} />{t('day.signIn')}</Pressable>
              )}
            </div>
          </section>
        )}
        {(underWay || liveTrips.length > 0) && tripCards}
        {dayPlans}
      </div>

      <div className="ps2-cta-bar">
        <Pressable className="ps2-cta" haptic="tick" onClick={go}>
          <span>{ctaLabel}</span>
          <span className="ps2-cta-go" aria-hidden="true"><ArrowRightIcon size={22} /></span>
        </Pressable>
      </div>
    </div>
  );
}
