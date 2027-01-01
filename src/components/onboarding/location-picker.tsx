import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronRight, LocateFixed, Search } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import {
  districtById,
  districtName,
  findDistrict,
  matchDistricts,
  type District,
} from "@/lib/districts";
import {
  detectPlace,
  locationFromCity,
  locationFromDistrict,
  readStoredLocation,
  type StoredLocation,
} from "@/lib/user-location";
import { searchCities, type CityResult } from "@/lib/geocoding";
import { deviceTimeZone } from "@/components/today/use-home-timings";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { FocusSafeButton } from "@/components/ui/focus-safe-button";
import { cn } from "@/lib/utils";

type GeoStatus = "idle" | "locating" | "found" | "abroad" | "denied" | "unavailable";
/** none: a district is missing; noMatch: nothing by that name; ambiguous: several match, pick one. */
type InputError = "none" | "noMatch" | "ambiguous" | null;
type CityStatus = "idle" | "loading" | "ready" | "error";
/** One row of the suggestion list: a Bangladesh district, or a city from the worldwide search. */
export type Suggestion = { kind: "district"; d: District } | { kind: "city"; c: CityResult };

/** Wait this long after the last keystroke before searching cities (one request per pause, not per letter). */
const CITY_DEBOUNCE_MS = 300;
/** Then the page suggests searching; an answer after this still counts. */
const LOCATE_GIVE_UP_MS = 12_000;

/** Why a typed name cannot be used as it is. */
function inputErrorFor(query: string): Exclude<InputError, null> {
  if (!query.trim()) return "none";
  return matchDistricts(query, 2).length > 1 ? "ambiguous" : "noMatch";
}

/**
 * The visitor's place (device position, or a search for a district or city), shared by the welcome screen and the
 * location sheet. `resolve()` returns the location to save, or null after showing why it cannot be used.
 * `onSubmit` runs on Enter with a usable choice.
 */
export function useLocationPicker({ onSubmit }: { onSubmit?: (loc: StoredLocation) => void } = {}) {
  const locale = useLocale();
  const [choice, setChoice] = useState<StoredLocation | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [geo, setGeo] = useState<GeoStatus>("idle");
  /** Districts around the detected position, to correct a wrong guess. */
  const [near, setNear] = useState<District[]>([]);
  const [error, setError] = useState<InputError>(null);
  const [cities, setCities] = useState<CityResult[]>([]);
  const [cityStatus, setCityStatus] = useState<CityStatus>("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  /** The running location request; null once the visitor types or picks instead, so a late answer cannot replace that. */
  const locating = useRef<{ giveUp: number } | null>(null);
  const nameOf = (d: District) => districtName(d, locale);

  // A returning visitor (changing the district) sees the current choice; read after mount (localStorage).
  useEffect(() => {
    const stored = readStoredLocation();
    if (!stored || stored.kind === "default") return;
    const d = districtById(stored.districtId);
    // Reading the device's storage after mount (see above) is a response to external state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(stored);
    if (!d && stored.label) setQuery(stored.label);
    if (d) setQuery(districtName(d, locale));
    // Only on mount: later locale switches keep what the visitor typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Worldwide cities for what is typed (2+ letters), debounced; a stale answer is aborted.
  const trimmed = query.trim();
  const searchable = open && trimmed.length >= 2 && !(choice?.kind === "city" && choice.label === query);
  useEffect(() => {
    if (!searchable) {
      // Resetting the search when the field stops being searchable; the lookup itself is external (network).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCityStatus("idle");
      setCities([]);
      return;
    }
    const controller = new AbortController();
    setCityStatus("loading");
    const timer = setTimeout(() => {
      searchCities(trimmed, locale.startsWith("bn") ? "bn" : "en", controller.signal)
        .then((found) => {
          setCities(found);
          setCityStatus("ready");
        })
        .catch((e: unknown) => {
          if (!(e instanceof DOMException && e.name === "AbortError")) setCityStatus("error");
        });
    }, CITY_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchable, trimmed, locale]);

  const suggestions: Suggestion[] = open
    ? [
        ...matchDistricts(query).map((d) => ({ kind: "district" as const, d })),
        ...(cityStatus === "ready" ? cities.map((c) => ({ kind: "city" as const, c })) : []),
      ]
    : [];

  function stopLocating() {
    window.clearTimeout(locating.current?.giveUp);
    locating.current = null;
    setGeo("idle");
  }
  useEffect(() => () => window.clearTimeout(locating.current?.giveUp), []);

  function pickSuggestion(s: Suggestion) {
    if (s.kind === "district") pick(s.d);
    else pickCity(s.c);
  }

  function pickCity(c: CityResult) {
    const loc = locationFromCity(c);
    if (!loc) return;
    setChoice(loc);
    setQuery(loc.label ?? c.name);
    setOpen(false);
    setActive(-1);
    setError(null);
    stopLocating();
  }

  function pick(d: District) {
    setChoice(locationFromDistrict(d));
    setQuery(nameOf(d));
    setOpen(false);
    setActive(-1);
    setError(null);
    stopLocating();
  }

  /** Another of the nearby districts than the detected one. */
  function correct(d: District) {
    setChoice(locationFromDistrict(d));
    setError(null);
  }

  function onType(value: string) {
    setQuery(value);
    setOpen(true);
    setActive(-1);
    setError(null);
    stopLocating();
    // Typing replaces an earlier pick unless the text still names it.
    const stillNamed =
      (choice?.districtId && findDistrict(value)?.id === choice.districtId) || (choice?.kind === "city" && choice.label === value);
    if (choice && !stillNamed) setChoice(null);
  }

  function resolve(): StoredLocation | null {
    const typed = findDistrict(query);
    const loc = choice ?? (typed ? locationFromDistrict(typed) : null);
    if (!loc) {
      setError(inputErrorFor(query));
      // An ambiguous name opens the list to pick from.
      setOpen(true);
      inputRef.current?.focus();
    }
    return loc;
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp" && suggestions.length) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const highlighted = suggestions[active];
      if (highlighted) {
        pickSuggestion(highlighted);
        return;
      }
      if (choice || findDistrict(query)) {
        const loc = resolve();
        if (loc) onSubmit?.(loc);
        return;
      }
      if (query.trim()) setError(inputErrorFor(query));
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      setActive(-1);
    }
  }

  function locate() {
    setError(null);
    setOpen(false);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeo("unavailable");
      return;
    }
    stopLocating();
    setGeo("locating");
    // Some webviews (the Mac app) never answer and ignore `timeout`, and Chrome on Android counts the time its
    // permission question is open: the page's own timer ends the wait, and `timeout` leaves room to answer.
    const request = { giveUp: window.setTimeout(() => setGeo("unavailable"), LOCATE_GIVE_UP_MS) };
    locating.current = request;
    const answered = () => {
      window.clearTimeout(request.giveUp);
      return locating.current === request;
    };
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!answered()) return;
        // The position itself is never kept: a district in Bangladesh, 2 decimals abroad.
        const found = detectPlace(pos.coords.latitude, pos.coords.longitude, deviceTimeZone());
        if (!found) return setGeo("unavailable");
        setChoice(found.place);
        setNear(found.near);
        setQuery("");
        setGeo(found.near.length ? "found" : "abroad");
      },
      (err) => {
        if (answered()) setGeo(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      { enableHighAccuracy: false, timeout: 60_000, maximumAge: 10 * 60_000 },
    );
  }

  return {
    choice,
    query,
    open,
    setOpen,
    active,
    geo,
    near,
    error,
    inputRef,
    suggestions,
    cityStatus,
    searchable,
    correct,
    pickSuggestion,
    onType,
    onKeyDown,
    locate,
    resolve,
  };
}

export type LocationPickerState = ReturnType<typeof useLocationPicker>;

/**
 * The fields: a "use my location" row, what it found (in Bangladesh with the nearby districts, to correct it), and a
 * search field for anyone who does not share a position. Messages are gentle and never red.
 */
export function LocationPickerFields({ picker, className }: { picker: LocationPickerState; className?: string }) {
  const t = useTranslations("onboarding");
  const locale = useLocale();
  const listId = useId();
  const statusId = useId();
  const errorId = useId();
  const helperId = useId();
  const inputId = useId();
  const { choice, query, active, geo, near, error, inputRef, suggestions, cityStatus, searchable } = picker;
  const districtCount = suggestions.filter((s) => s.kind === "district").length;
  // The list shows while there are matches, or the city search has something to say (loading, none, error).
  const listOpen = suggestions.length > 0 || (searchable && cityStatus !== "idle");
  const nameOf = (d: District) => districtName(d, locale);

  const geoText: Record<Exclude<GeoStatus, "idle">, string> = {
    locating: t("geoLocating"),
    found: t("geoFound", { district: choice?.districtId ? nameOf(districtById(choice.districtId)!) : "" }),
    abroad: t("geoAbroad", { place: choice?.label ?? "" }),
    denied: t("geoDenied"),
    unavailable: t("geoUnavailable"),
  };

  return (
    <div className={cn("flex flex-col gap-6", className)}>
      <div className="flex flex-col gap-2">
        <FocusSafeButton
          type="button"
          onClick={picker.locate}
          disabled={geo === "locating"}
          aria-describedby={geo !== "idle" ? statusId : undefined}
          className="rp-row flex min-h-[52px] items-center gap-4 rounded-rp-md bg-rp-surface px-4 text-left font-medium text-rp-accent transition-colors hover:bg-rp-accent-tint/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus disabled:opacity-60"
        >
          <LocateFixed size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
          <span className="min-w-0 flex-1">{t("useLocation")}</span>
          <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
        </FocusSafeButton>
        <p id={statusId} role="status" aria-live="polite" className={cn("rp-small px-4 text-rp-ink", geo === "idle" && "sr-only")}>
          {geo === "idle" ? "" : geoText[geo]}
        </p>
        {geo === "found" ? (
          <ul aria-label={t("nearby")} className="overflow-hidden rounded-rp-md bg-rp-surface">
            {near.map((d) => {
              const selected = choice?.districtId === d.id;
              return (
                <li key={d.id} className="relative after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-rp-rule last:after:hidden">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => picker.correct(d)}
                    className="rp-row flex min-h-[52px] w-full items-center gap-4 px-4 text-left text-rp-ink transition-colors hover:bg-rp-accent-tint/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rp-focus"
                  >
                    <span className="min-w-0 flex-1">{nameOf(d)}</span>
                    {selected ? <Check size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className="relative flex flex-col gap-2">
        <label htmlFor={inputId} className="rp-caption text-rp-muted">
          {t("districtLabel")}
        </label>
        <div
          className={cn(
            "flex h-11 items-center gap-2 rounded-rp-input border bg-rp-surface px-3 focus-within:ring-2 focus-within:ring-rp-focus",
            error ? "border-rp-focus" : "border-rp-input",
          )}
        >
          <Search size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={listOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={[helperId, errorId, geo !== "idle" ? statusId : ""].filter(Boolean).join(" ")}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={t("districtPlaceholder")}
            value={query}
            onChange={(e) => picker.onType(e.target.value)}
            onKeyDown={picker.onKeyDown}
            onFocus={() => query && picker.setOpen(true)}
            onBlur={() => setTimeout(() => picker.setOpen(false), 120)}
            className="rp-row h-full min-w-0 flex-1 bg-transparent text-rp-ink outline-none placeholder:text-rp-muted"
          />
        </div>
        <p id={helperId} className="sr-only">
          {t("districtHelper")}
        </p>
        <ul
          id={listId}
          role="listbox"
          aria-label={t("suggestions")}
          className={cn(
            "absolute inset-x-0 top-[76px] z-20 overflow-hidden rounded-rp-md border border-rp-rule bg-rp-elevated py-1 shadow-lg",
            "max-h-[min(60dvh,420px)] overflow-y-auto",
            !listOpen && "hidden",
          )}
        >
          {suggestions.map((s, i) => (
            <SuggestionRow
              key={s.kind === "district" ? `d-${s.d.id}` : `c-${s.c.id}`}
              heading={
                i === 0 && s.kind === "district"
                  ? t("sectionDistricts")
                  : i === districtCount && s.kind === "city"
                    ? t("sectionCities")
                    : null
              }
              id={`${listId}-${i}`}
              active={i === active}
              onPick={() => picker.pickSuggestion(s)}
              name={s.kind === "district" ? nameOf(s.d) : s.c.name}
              detail={s.kind === "district" ? (locale.startsWith("bn") ? s.d.en : s.d.bn) : s.c.detail}
            />
          ))}
          {searchable && cityStatus !== "ready" && cityStatus !== "idle" ? (
            <li role="presentation" className="flex flex-col">
              <span className="rp-caption px-4 pt-2 pb-1 text-rp-muted">{t("sectionCities")}</span>
              {cityStatus === "loading" ? (
                <span aria-hidden="true" className="flex flex-col gap-3 px-4 py-2">
                  {[0, 1, 2].map((k) => (
                    <span key={k} className="h-5 w-2/3 animate-pulse rounded-rp-sm bg-rp-accent-tint" />
                  ))}
                </span>
              ) : (
                <span className="rp-small px-4 py-2 text-rp-muted">{t("cityError")}</span>
              )}
            </li>
          ) : null}
          {searchable && cityStatus === "ready" && suggestions.length === districtCount ? (
            <li role="presentation" className="rp-small px-4 py-3 text-rp-muted">
              {t("cityNone")}
            </li>
          ) : null}
        </ul>
        {searchable ? (
          <p role="status" aria-live="polite" className="sr-only">
            {cityStatus === "loading" ? t("citySearching") : cityStatus !== "ready" && cityStatus !== "idle" ? t("cityError") : cityStatus === "ready" && suggestions.length === districtCount ? t("cityNone") : ""}
          </p>
        ) : null}
        {/* Always in the DOM so screen readers announce the message when it appears. */}
        <p id={errorId} role="alert" className={cn("rp-small text-rp-ink", !error && "sr-only")}>
          {error === "none" ? t("chooseFirst") : error === "noMatch" ? t("noMatch") : error === "ambiguous" ? t("ambiguous") : ""}
        </p>
      </div>
    </div>
  );
}

/** One option row; a section heading (Bangladesh districts / Cities worldwide) is drawn above the first of each kind. */
function SuggestionRow({
  heading,
  id,
  active,
  onPick,
  name,
  detail,
}: {
  heading: string | null;
  id: string;
  active: boolean;
  onPick: () => void;
  name: string;
  detail: string;
}) {
  return (
    <>
      {heading ? (
        <li role="presentation" className="rp-caption px-4 pt-2 pb-1 text-rp-muted">
          {heading}
        </li>
      ) : null}
      <li
        id={id}
        role="option"
        aria-selected={active}
        // mousedown (not click) so the input's blur does not close the list first.
        onMouseDown={(e) => {
          e.preventDefault();
          onPick();
        }}
        className={cn(
          "rp-row flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 text-rp-ink",
          active ? "bg-rp-accent-tint" : "hover:bg-rp-accent-tint/60",
        )}
      >
        <span className="min-w-0 truncate">{name}</span>
        <span className="rp-caption shrink-0 truncate text-rp-muted">{detail}</span>
      </li>
    </>
  );
}
