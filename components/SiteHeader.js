export default function SiteHeader({ children }) {
  return (
    <header className="masthead">
      <div className="masthead-in">
        <p className="brand"><a href="/" className="brand-link"><span lang="hi" className="brand-hi">कुण्डली</span> Vedic Reader</a></p>
        {children}
      </div>
    </header>
  );
}
