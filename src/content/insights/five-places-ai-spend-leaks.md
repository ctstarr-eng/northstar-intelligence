---
title: Five places your AI spend is leaking
description: The most common sources of wasted model spend, and how to check for each one in an afternoon.
date: 2026-12-01
---

> Starter post. Edit or replace it with your own writing; it's here to show how posts work.

Most teams don't overspend on AI because of one big mistake. They overspend because of five small ones that compound.

## 1. Every request goes to the biggest model

Classification, extraction, and short rewrites rarely need a frontier model. Route them to a smaller one and keep the large model for the hard cases.

**Check:** group a week of requests by task type and look at which model served each.

## 2. Prompts carry dead weight

System prompts grow by accretion. Instructions for features that no longer exist, duplicated examples, and full documents pasted "just in case" all cost tokens on every call.

**Check:** measure the average input tokens per request and read your longest system prompt start to finish.

## 3. Nothing is cached

If many requests share the same long prefix (instructions, tool definitions, reference docs), prompt caching can cut the cost of that prefix substantially. Exact-match response caching helps for repeated questions.

**Check:** see how much of your input is identical across requests.

## 4. Retrieval returns too much

Sending twenty retrieved chunks when three are relevant costs more *and* tends to lower answer quality.

**Check:** log how many retrieved chunks the final answer actually used.

## 5. Nobody owns the bill

When cost isn't broken down per feature, no one can tell which feature is expensive.

**Check:** tag every request with the feature that made it, then chart spend by tag.

---

Want a second pair of eyes? Book a free audit call.
