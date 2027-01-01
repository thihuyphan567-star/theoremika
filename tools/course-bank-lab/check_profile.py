"""Ветвление двух независимых авторских проверок профильной математики."""
from importlib import import_module

def source(f):
    if f.startswith('p1-'): return import_module('check_profile_first')
    if f.startswith('pro-'): return import_module('check_profile_advanced')
    raise ValueError(f)

def key(f,n,q):
    return source(f).key(f,n,q)

def proof(f,n,q):
    return source(f).proof(f,n,q)

