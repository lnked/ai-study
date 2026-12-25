export const openingQuestion = "Спустило колесо. Что вы ищете на сайте веломастерской?"

export function CourseArt() {
  return (
    <figure className="repair-example">
      <figcaption>Из первого урока</figcaption>
      <p>{openingQuestion}</p>
      <svg viewBox="0 0 390 202" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 184H375" strokeWidth="2" />
        {[89, 298].map((cx) => (
          <g key={cx} transform={`translate(${cx} 119)`}>
            {Array.from({ length: 10 }, (_, i) => (
              <path key={i} d="M0-58V58" transform={`rotate(${i * 18})`} strokeOpacity=".36" />
            ))}
            <circle r="62" strokeWidth="7" />
            <circle r="55" />
            <circle r="6" fill="currentColor" />
          </g>
        ))}
        <path d="M89 119L182 135M89 119L182 105" strokeWidth="2" />
        <path d="M150 46L89 119H182L259 60M150 46L253 38M141 22L182 119M298 119Q284 110 269 81L246 20"
          stroke="#df4a20" strokeWidth="9" />
        <path d="M141 22L151 46M252 32L243 12H269C293 12 293 37 276 37H269" strokeWidth="6" />
        <path d="M121 16Q122 28 140 25L166 19Q170 16 164 15H124Z" fill="currentColor" />
        <circle cx="182" cy="119" r="16" strokeWidth="4" />
        <path d="M171 94L193 144M161 94H177M187 144H203" strokeWidth="5" />
        <path d="M91 119L182 119" strokeWidth="3" />
      </svg>
      <div><span>Замена камеры</span><strong>500 ₽</strong></div>
    </figure>
  )
}
