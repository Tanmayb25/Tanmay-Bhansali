// Your films, grouped by genre. Each genre gets its own cinema screen, in this order.
// `favourite: true` puts a film on the screen itself (the first three fit).
// Everything else shows in the full list. `year` and `note` are optional.
//
// PLACEHOLDERS: replace every "Film title" below, and add, rename or remove genres freely. For example:
//   { title: 'The film', year: 2010, favourite: true, note: 'One line on why it stayed with you.' },
const placeholder = () => [
  { title: 'Film title one', favourite: true, note: 'Placeholder. Why this one stayed with you.' },
  { title: 'Film title two', favourite: true, note: 'Placeholder.' },
  { title: 'Film title three' },
  { title: 'Film title four' },
]

export const MOVIES_LINE = 'I think films are the best way to tell a story.'

export const FILMS = {
  Drama: placeholder(),
  Thriller: placeholder(),
  Comedy: placeholder(),
  'Sci-fi': placeholder(),
  Action: placeholder(),
}

// screen colour for each genre, repeated if there are more genres than colours
export const SCREEN_COLOURS = ['#ff5a2b', '#ffc21a', '#ff8fb8', '#6fd3e6', '#b6e05a', '#c7a6ff']
