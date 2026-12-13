import express from 'express';
import { StreamModel } from '../models';
import { ApiResponse } from '../types';
import { canonicalSeasonName, currentSeason, resolveSeason, seasonSortKey } from '../utils/seasons';

const router = express.Router();

const seasonSummaries = async () => {
  const counts = await StreamModel.aggregate([{ $group: { _id: '$eventInfo.season', count: { $sum: 1 } } }]);
  const current = currentSeason();
  const byName = new Map<string, { name: string; year: number | null; label: string | null; current: boolean; streamCount: number }>();

  const ensure = (name: string) => {
    const known = resolveSeason(name);
    const entry = byName.get(name) ?? {
      name,
      year: known?.year ?? null,
      label: known?.label ?? null,
      current: known ? known.year === current.year : false,
      streamCount: 0,
    };
    byName.set(name, entry);
    return entry;
  };

  ensure(current.game);
  counts.forEach(({ _id, count }) => {
    if (!_id) return;
    ensure(canonicalSeasonName(_id)).streamCount += count;
  });

  return Array.from(byName.values()).sort(
    (a, b) => seasonSortKey(b.name) - seasonSortKey(a.name) || a.name.localeCompare(b.name)
  );
};

router.get('/seasons', async (req, res) => {
  try {
    const seasons = await seasonSummaries();
    const response: ApiResponse = {
      success: true,
      message: 'Seasons retrieved successfully',
      data: seasons.map((season) => season.name)
    };
    res.json(response);
  } catch (error) {
    console.error('Get seasons error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve seasons'
    });
  }
});

router.get('/season-details', async (req, res) => {
  try {
    const response: ApiResponse = {
      success: true,
      message: 'Seasons retrieved successfully',
      data: {
        current: currentSeason(),
        seasons: await seasonSummaries()
      }
    };
    res.json(response);
  } catch (error) {
    console.error('Get season details error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve seasons'
    });
  }
});

// Get available match types
router.get('/match-types', async (req, res) => {
  try {
    // Match types removed
    const response: ApiResponse = {
      success: true,
      message: 'Match types retrieved successfully',
      data: []
    };

    res.json(response);
  } catch (error) {
    console.error('Get match types error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve match types'
    });
  }
});

// Search teams
router.get('/teams/search', async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q || typeof q !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Search query is required'
      });
    }

    const query = q.trim();
    
    // Search by team number or name across matches and bookmarks
    const streams = await StreamModel.find({
      $or: [
        { 'matches.alliances.teams.number': parseInt(query) || 0 },
        { 'matches.alliances.teams.name': new RegExp(query, 'i') },
        { 'bookmarks.teams.number': parseInt(query) || 0 },
        { 'bookmarks.teams.name': new RegExp(query, 'i') }
      ]
    }).select('matches.alliances.teams bookmarks.teams');

    // Extract unique teams
    const teams = new Map();
    
    streams.forEach(stream => {
      // Process teams from matches
      stream.matches?.forEach(match => {
        match.alliances?.forEach(alliance => {
          alliance.teams?.forEach(team => {
            const key = `${team.number}-${team.name}`;
            if (!teams.has(key)) {
              teams.set(key, {
                number: team.number,
                name: team.name
              });
            }
          });
        });
      });

      // Process teams from bookmarks
      stream.bookmarks?.forEach(bookmark => {
        bookmark.teams?.forEach(team => {
          const key = `${team.number}-${team.name}`;
          if (!teams.has(key)) {
            teams.set(key, {
              number: team.number,
              name: team.name
            });
          }
        });
      });
    });

    const teamResults = Array.from(teams.values())
      .filter(team => 
        team.number.toString().includes(query) || 
        team.name.toLowerCase().includes(query.toLowerCase())
      )
      .sort((a, b) => a.number - b.number)
      .slice(0, 20);

    const response: ApiResponse = {
      success: true,
      message: 'Team search completed',
      data: teamResults
    };

    res.json(response);
  } catch (error) {
    console.error('Team search error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search teams'
    });
  }
});

// Get available venues
router.get('/venues', async (req, res) => {
  try {
    const venues = await StreamModel.distinct('eventInfo.venue').sort();
    
    const response: ApiResponse = {
      success: true,
      message: 'Venues retrieved successfully',
      data: venues
    };

    res.json(response);
  } catch (error) {
    console.error('Get venues error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve venues'
    });
  }
});

// Get available event codes
router.get('/event-codes', async (req, res) => {
  try {
    const eventCodes = await StreamModel.distinct('eventInfo.eventCode').sort();
    
    const response: ApiResponse = {
      success: true,
      message: 'Event codes retrieved successfully',
      data: eventCodes
    };

    res.json(response);
  } catch (error) {
    console.error('Get event codes error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve event codes'
    });
  }
});

export default router;
