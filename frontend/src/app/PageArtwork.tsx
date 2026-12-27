import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./landing.css";

export function PageArtwork() {
  return (
    <>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <symbol id="sprite-doc" viewBox="0 0 12 12" shapeRendering="crispEdges">
            <rect x="3" y="0" width="7" height="11" fill="#0F1B2D"/>
            <rect x="4" y="1" width="5" height="9" fill="#FBF9F4"/>
            <rect x="4" y="4" width="5" height="1" fill="#C9D8FF"/>
            <rect x="4" y="8" width="5" height="1" fill="#C9D8FF"/>
            <rect x="5" y="5" width="1" height="1" fill="#0F1B2D"/>
            <rect x="7" y="5" width="1" height="1" fill="#0F1B2D"/>
            <rect x="5" y="7" width="3" height="1" fill="#C2410C"/>
            <rect x="2" y="5" width="1" height="3" fill="#1F4BFF"/>
            <rect x="10" y="4" width="1" height="3" fill="#1F4BFF"/>
            <rect x="4" y="11" width="1" height="1" fill="#0F1B2D"/>
            <rect x="8" y="11" width="1" height="1" fill="#0F1B2D"/>
          </symbol>

          <symbol id="sprite-img" viewBox="0 0 12 12" shapeRendering="crispEdges">
            <rect x="1" y="1" width="10" height="9" fill="#0F1B2D"/>
            <rect x="2" y="2" width="8" height="7" fill="#1F4BFF"/>
            <rect x="2" y="2" width="8" height="2" fill="#C9D8FF"/>
            <rect x="6" y="3" width="1" height="1" fill="#FF4612"/>
            <rect x="3" y="6" width="3" height="3" fill="#FBF9F4"/>
            <rect x="6" y="5" width="2" height="4" fill="#E9EEFF"/>
            <rect x="8" y="6" width="2" height="3" fill="#C9D8FF"/>
            <rect x="3" y="10" width="1" height="1" fill="#0F1B2D"/>
            <rect x="8" y="10" width="1" height="1" fill="#0F1B2D"/>
          </symbol>

          <symbol id="sprite-table" viewBox="0 0 12 12" shapeRendering="crispEdges">
            <rect x="1" y="1" width="10" height="9" fill="#0F1B2D"/>
            <rect x="2" y="2" width="3" height="2" fill="#1F4BFF"/>
            <rect x="6" y="2" width="4" height="2" fill="#1F4BFF"/>
            <rect x="2" y="5" width="3" height="1" fill="#C9D8FF"/>
            <rect x="6" y="5" width="4" height="1" fill="#C9D8FF"/>
            <rect x="2" y="7" width="3" height="1" fill="#C9D8FF"/>
            <rect x="6" y="7" width="4" height="1" fill="#C9D8FF"/>
            <rect x="3" y="10" width="1" height="1" fill="#0F1B2D"/>
            <rect x="8" y="10" width="1" height="1" fill="#0F1B2D"/>
          </symbol>
        </defs>
      </svg>
      <div className="hero-frame" aria-hidden="true"></div>
      <div className="hero-vlines" aria-hidden="true"></div>
      <i className="hero-cross" style={{"left": "9%", "top": "24%"} as React.CSSProperties} aria-hidden="true"></i>
      <i className="hero-cross" style={{"right": "9%", "top": "68%"} as React.CSSProperties} aria-hidden="true"></i>
      <i className="hero-cross" style={{"left": "22%", "bottom": "12%"} as React.CSSProperties} aria-hidden="true"></i>
      <i className="hero-cross" style={{"right": "26%", "top": "16%"} as React.CSSProperties} aria-hidden="true"></i>

      <div className="hero-deco hero-deco--l" aria-hidden="true">
        <i className="blk b1"></i><i className="blk b2"></i><i className="blk b3"></i><i className="blk b4"></i><i className="blk b5"></i>
        <svg className="sprite sprite--doc" viewBox="0 0 12 12"><use href="#sprite-doc"/></svg>
      </div>
      <div className="hero-deco hero-deco--r" aria-hidden="true">
        <i className="diamond"></i><i className="blk b1"></i><i className="blk b2"></i><i className="blk b3"></i><i className="blk b4"></i>
        <svg className="sprite sprite--img" viewBox="0 0 12 12"><use href="#sprite-img"/></svg>
      </div>
      <svg className="hero-pix" viewBox="0 0 12 12" aria-hidden="true"><use href="#sprite-table"/></svg>
    </>
  );
}
