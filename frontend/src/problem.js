/** What to tell the reader when a request to the server fails. */
export default (error, fallback = "Something went wrong. Please try again.") => error?.response?.data?.error || fallback;
