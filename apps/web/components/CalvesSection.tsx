import Link from 'next/link'

const CANADA =
  'https://www.canada.ca/en/environment-climate-change/services/species-risk-public-registry/recovery-strategies/northern-southern-killer-whales-2018.html'
const WASSER = 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0179824'

/** The end of the seasons page: when calves are born, and what salmon has to do with it. */
export function CalvesSection() {
  return (
    <section className="s-calves" aria-labelledby="calves">
      <div className="in">
        <h2 id="calves">When calves are born</h2>
        <p>Calves are born all year, but births seem to peak from fall to spring.</p>
        <dl>
          <div>
            <dt>16–17 months</dt>
            <dd>a typical pregnancy, one of the longest of any whale</dd>
          </div>
          <div>
            <dt>About 6 years</dt>
            <dd>the usual gap between calves for a Southern Resident mother</dd>
          </div>
          <div>
            <dt>For life</dt>
            <dd>how long sons and daughters stay with their mother’s family</dd>
          </div>
        </dl>
        <h3>Why salmon matters</h3>
        <p>
          A 2017 study found that up to 69% of the Southern Resident pregnancies it detected did not lead to a live calf. It named low numbers of
          Chinook salmon as a significant cause of the later losses.
        </p>
        <p className="src">
          Sources:{' '}
          <a href={CANADA} target="_blank" rel="noopener noreferrer">
            Government of Canada (2018)
          </a>
          ,{' '}
          <a href={WASSER} target="_blank" rel="noopener noreferrer">
            Wasser et al. (2017), PLOS ONE
          </a>
        </p>
        <Link className="go" href="/">
          Explore the full map
        </Link>
      </div>
    </section>
  )
}
