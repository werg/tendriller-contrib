---
id: "share-a-browser-together"
title: "Share a browser in a call or room"
summary: "Let everyone in a page see and use one live website that loads through one person's computer."
group: "Media, sensors and live views"
tags: ["browser", "call", "collaboration", "consent"]
choices: ["Shared browser or screen share", "Everyone may act or only watch", "Recorded or not", "Together or just me", "Private or public room"]
capabilities: ["@chronolog/browser companion"]
evidence: "explained"
related: ["share-live-signals", "coordinate-participants", "choose-page-governance"]
sources: ["tendriller-contrib:templates/call/facets/browser.mjs", "tendriller-contrib:templates/call/domain.mjs"]
---

# Share a browser in a call or room

Use a shared browser when people need to work on the same website together: fill in a form, compare options, or walk someone through a tool. Everyone runs their own live copy of the page, so it is sharp, responds at once and needs far less data than a screen share. What one person clicks, types or draws happens for everyone. Choose an ordinary screen share when what you want to show is not a website, or when the site refuses to open.

The `call` template includes it as the **Shared browser** view (`?view=browser`).

## Start sharing

One person needs the standalone `tendril` binary (no Node.js required) or the npm kit on Node.js 24 or later. The shared page itself is the public `@chronolog/browser` package: the call imports `@chronolog/browser/viewer` and `@chronolog/browser/domain`.

1. Run `tendril share https://example.com`. The terminal prints an eight-digit code.
2. In the call, open **Shared browser**, enter the code, choose **Record it** or **Do not record**, and then **Start sharing**. Your browser may ask whether this page can connect to a program on your computer. Allow it.
3. Ask the others to open **Shared browser** too.

Choose **Stop sharing** to end it, or press Ctrl+C in the terminal. If your tab reloads, enter the same code again.

Share from Chrome or Edge. Safari blocks the connection to the program.

## Record it, or leave no trace

- **Record it** keeps the page's contents and everything done on it in the call's log. Afterwards anyone who can read the call can open **Recordings** and step through it, or play it. The page runs again from the log and asks the website for nothing. Use this for reviews, walkthroughs and decisions you want to come back to.
- **Do not record** keeps everything between the open tabs. Nothing goes into the log, and it is gone when you stop.

Everyone sees which of the two it is. You cannot change it while sharing: stop and start again.

## Together, or just you

Scrolling is private, so people can read at their own pace. To look around without taking the others along, choose **Just me**: your page stays as it is, what you do is not shared and nothing is submitted. Choose it again to be back with the others.

Pages may differ a little, for example in what a feed shows. If someone uses something your page does not have, choose **Catch up**.

## Decide who may act

Everyone who can write in the page can use the website at first. Tick **Others may only watch until I let them** when you start, and change each person under **People**.

- **Submissions wait for you.** When someone else submits something, choose **Allow once**, **Allow here** or **Deny**.
- **Passwords and card fields stay with you.** They are never sent to others or logged, and only you can fill them in.
- **The page starts signed out.** If you sign in, others see what you see there. Parts of their page can stay empty, because their copies may load only what yours loaded too. Under **People** you can allow their copies to load from that site with your account. Do that only with people you trust: someone who tampers with their copy could read anything the account can see there.

Everything visible on the page is visible to everyone. Do not open what you would not show them.

## Check whether the room is public

A recording keeps every address, click, typed text and what the page showed, for good. On a public page anyone with the link can read it, and visitors choose **Join in** to take part. The view asks you to confirm this first. Use a private page, or **Do not record**, for anything personal.

## Add it to another page

Copy `facets/browser.mjs` from the `call` template, add the facet to `facets.json`, and spread `browserImports` and `browserTopics` from `@chronolog/browser/domain` into your `domain.mjs`. Outside the call room, pass the page's direct links yourself: `links: attachment.rtc`. A page that is already deployed needs to be published again so the new topic is bound. Before that the view says it is not set up in this room.

People who cannot connect directly need a TURN server in the page's connection settings, as for video. There is no other way for the page to reach them.
