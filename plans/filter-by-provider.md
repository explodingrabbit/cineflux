# Filter by provider

I want to add filtering of the watchlist by watch providers. Currently watch providers aren't stored against items in the watchlist. 

We will need to store the current watch providers, along with the date of retrieval and region when a film is added to the watchlist. Since watch providers change over time, we will need to update watch providers for each film in the watchlist in the background. We should use the date of retrieval as a reference, and update watch providers for each film when the data is more than say, a week old (or some other constant period of time). While doing this we should make sure to throttle requests to TMDB.

Add a new filter section to the watchlist filters. The user will be able to toggle filtering by watch providers on and off. Within the filter section they can toggle on and off specific providers from a list. The specific providers toggled will be remembered independently of whether filtering by watch provider is enabled.

[UI layout](https://claude.ai/artifact/VrQxuLKszBkPpPRk6tzqCH) (ignore the watchlist results layout)

In the watchlist results, for each film display inline icons for each watch provider available for that film.

