import { useTranslation } from 'react-i18next'
import type { PreparedImage } from './image'
import { boxPercent } from './image'
import type { Prediction } from '../../types/api'
export function ImagePreview({ image, result }: { image: PreparedImage; result: Prediction | null }) {
  const { t } = useTranslation()
  return <figure className="image-figure"><div className="image-stage" style={{ aspectRatio: `${image.width}/${image.height}` }} data-testid="image-stage">
    <img src={image.url} alt={t('lab.preview')} width={image.width} height={image.height}/>
    <div className="box-layer" aria-label={t('lab.detectionsLegend')}>
      {result?.detections.map((d,i) => { const b = boxPercent(d.boundingBox, image.width, image.height); return <div key={i} className={`detection-box color-${i%3}`} data-testid="detection-box" style={{ left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, height: `${b.height}%` }}><span className="box-label" dir="ltr">{i+1}. {d.className} · {(d.confidence*100).toFixed(1)}%</span></div> })}
    </div>
  </div><figcaption>{t('lab.caption')}</figcaption></figure>
}
