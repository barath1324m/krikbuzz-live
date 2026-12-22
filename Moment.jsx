import React from "react";
import { Crown } from "lucide-react";
import "./moment.css";

function Stumps() {
  return (
    <svg className="wood" viewBox="0 0 90 92" aria-hidden="true">
      {[25, 45, 65].map((x, k) => (
        <g key={x} className={"post p" + k}>
          <rect x={x - 4} y="17" width="8" height="68" rx="3" fill="#fff2dd" />
          <path
            d={"M" + (x - 4) + " 26h8m-8 6h8m-8 35h8"}
            stroke="#ff3b51"
            strokeWidth="4"
          />
        </g>
      ))}
      {[22, 44].map((x, k) => (
        <rect
          key={x}
          className={"bail b" + k}
          x={x}
          y="11"
          width="24"
          height="5"
          rx="2"
          fill="#ffd267"
        />
      ))}
      <g className="strike">
        <circle cx="46" cy="43" r="12" fill="#e62449" stroke="#fff4cd" />
        <path
          d="M40 33q14 9 10 21"
          stroke="white"
          strokeWidth="2"
          strokeDasharray="2 1"
          fill="none"
        />
      </g>
    </svg>
  );
}
export default function Moment({ label, ball, fast = false }) {
  if (!label) return null;
  const milestone =
    ball.milestone ||
    (/CENTURY/.test(label) ? 100 : /FIFTY/.test(label) ? 50 : 0);
  const wicket = /WICKET|HAT-TRICK/.test(label);
  const kind = milestone
    ? "gold"
    : wicket
      ? "out"
      : label.includes("SIX")
        ? "six"
        : label.includes("FOUR")
          ? "four"
          : "";
  if (!kind) return <div className="flash">{label}</div>;
  const headline = milestone
    ? milestone === 50
      ? "FIFTY"
      : milestone === 100
        ? "CENTURY"
        : "MILESTONE"
    : wicket
      ? label.includes("HAT-TRICK")
        ? "HAT-TRICK"
        : "WICKET"
      : kind === "six"
        ? "SIX"
        : "FOUR";
  const detail = label.includes("🏆")
    ? label.split(" · ")[0]
    : wicket
      ? ball.bowler && ball.batter
        ? ball.bowler + " to " + ball.batter
        : "Wicket falls"
      : ball.batter;
  return (
    <div
      className={"moment " + kind + (fast ? " fast" : "")}
      role="status"
      aria-label={label}
    >
      <div className="rays" />
      {kind === "gold" ? (
        <div className="laurel">
          <Crown size={30} />
        </div>
      ) : (
        !wicket && (
          <div className="streak">
            <i />
          </div>
        )
      )}
      <div className="salute">
        {wicket ? (
          <Stumps />
        ) : (
          <div className="numeral">{milestone || (kind === "six" ? 6 : 4)}</div>
        )}
        <div className="callout">
          <div>{headline}</div>
          <div>{detail}</div>
        </div>
      </div>
      <div className="burst" aria-hidden="true">
        {Array.from({ length: milestone ? 46 : 25 }, (_, k) => (
          <i
            key={k}
            style={{
              "--theta": k * 137.508 + "deg",
              "--radius": 62 + ((k * 31) % 106) + "px",
              "--wait": 60 + (k % 7) * 32 + "ms",
            }}
          />
        ))}
      </div>
    </div>
  );
}
