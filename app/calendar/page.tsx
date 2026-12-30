import EventCalendar from "../components/EventCalendar";
import Header from "../components/home/Header";
import "../home.css";
import "../look.css";
import "../calendar.css";

export default function CalendarPage() {
  return (
    <main>
      <div className="hv" data-no-translate><Header page="calendar" /></div>
      <div className="calendarhero shell"><div className="eyebrow">Know the risk before it arrives</div><h1><span className="hero-main">See the dates.</span><span className="hero-sub">Prepare before the volatility.</span></h1><p>HALVER maps the next high-impact macro events so traders can reduce surprise, prepare positions, and know exactly when the market deserves extra attention.</p></div>
      <EventCalendar />
      <p className="shell disclaimer">Market information, not financial advice. You make the final call.</p>
      <footer className="shell footer"><span>HALVER · EVENT CALENDAR</span><span>Information → Preparation → Decision</span></footer>
    </main>
  );
}
